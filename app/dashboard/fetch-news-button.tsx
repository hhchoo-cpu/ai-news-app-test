"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TranslateBatchResult } from "@/lib/ai/translate-batch";
import type { IngestResult } from "@/lib/ingest";

// 번역 반복 호출의 안전 상한. 한 번에 6건 처리이므로 최대 300건. 비용 폭주를 막는 마지막 방어선이다.
const MAX_TRANSLATE_ROUNDS = 50;

type TranslateTotals = {
  succeeded: number;
  failed: number;
  numberFlagged: number;
  claudeCalls: number;
  // 마지막 응답 기준 값
  remaining: number;
  failedTotal: number;
};

type Outcome = {
  ingest: IngestResult | null;
  translate: TranslateTotals | null;
  // 번역 단계에서 중단된 이유 (키 미설정, 로그인 만료 등)
  translateError: string | null;
  error: string | null;
};

function isIngestResult(body: unknown): body is IngestResult {
  return typeof body === "object" && body !== null && "sources" in body && "insertedTotal" in body;
}

function isTranslateResult(body: unknown): body is TranslateBatchResult {
  return typeof body === "object" && body !== null && "claudeCalls" in body && "remaining" in body;
}

function errorMessage(body: unknown, fallback: string): string {
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
    ? body.error
    : fallback;
}

// 화면에 보이는 숫자는 모두 서버가 돌려준 값이다. 클라이언트에서 계산·추정하지 않는다. (합계만 응답을 더한다.)
export function FetchNewsButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<string>("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // 직전 번역 결과에 실패 건이 남아 있으면, 다음 클릭에서 그 건들을 다시 시도한다.
  const [retryNext, setRetryNext] = useState(false);

  async function fetchNews() {
    setLoading(true);
    setOutcome(null);
    setPhase("뉴스 가져오는 중…");

    const next: Outcome = { ingest: null, translate: null, translateError: null, error: null };
    const retry = retryNext;

    try {
      // 1단계: RSS 수집. 저장만 하고 Claude는 호출하지 않는다.
      const fetchResponse = await fetch("/api/news/fetch", { method: "POST" });
      const fetchBody: unknown = await fetchResponse.json().catch(() => null);

      if (fetchResponse.status === 401) {
        setOutcome({ ...next, error: "로그인이 필요합니다. 다시 로그인해 주세요." });
        return;
      }
      if (isIngestResult(fetchBody)) {
        next.ingest = fetchBody;
        router.refresh();
      } else {
        next.error = errorMessage(fetchBody, "뉴스를 가져오지 못했습니다.");
      }

      // 2단계: 대기 중인 기사를 Claude로 번역·요약·분류. 남은 건수가 0이 될 때까지 한 묶음씩 반복한다.
      // 수집이 실패했어도 이전에 저장된 대기 기사는 처리할 수 있다.
      const totals: TranslateTotals = {
        succeeded: 0,
        failed: 0,
        numberFlagged: 0,
        claudeCalls: 0,
        remaining: 0,
        failedTotal: 0,
      };
      let previousRemaining: number | null = null;

      for (let round = 0; round < MAX_TRANSLATE_ROUNDS; round += 1) {
        setPhase(
          previousRemaining === null
            ? "번역·요약 중…"
            : `번역·요약 중… (남은 ${previousRemaining}건)`,
        );
        const response = await fetch("/api/news/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // 실패 건 재시도는 사용자 동작 1회당 첫 호출에만 보낸다.
          body: JSON.stringify({ retry: round === 0 && retry }),
        });
        const body: unknown = await response.json().catch(() => null);

        if (response.status === 401) {
          next.translateError = "로그인이 필요합니다. 다시 로그인해 주세요.";
          break;
        }
        if (!isTranslateResult(body)) {
          next.translateError = errorMessage(body, "번역·요약을 처리하지 못했습니다.");
          break;
        }

        totals.succeeded += body.succeeded;
        totals.failed += body.failed;
        totals.numberFlagged += body.numberFlagged;
        totals.claudeCalls += body.claudeCalls;
        totals.remaining = body.remaining;
        totals.failedTotal = body.failedTotal;
        next.translate = { ...totals };
        // 카드가 하나씩 채워지는 것을 보여준다.
        router.refresh();

        if (body.remaining === 0) break;
        // 남은 건수가 줄지 않으면(저장 실패 등) 같은 기사를 계속 호출하지 않도록 멈춘다. (비용 통제)
        if (previousRemaining !== null && body.remaining >= previousRemaining) break;
        previousRemaining = body.remaining;
      }

      setRetryNext((next.translate?.failedTotal ?? 0) > 0);
      setOutcome(next);
    } catch {
      setOutcome({ ...next, error: "네트워크 오류로 처리하지 못했습니다." });
    } finally {
      setLoading(false);
      setPhase("");
    }
  }

  const failedSources = outcome?.ingest ? outcome.ingest.sources.filter((s) => !s.ok) : [];
  const hasFailure =
    outcome !== null &&
    (outcome.error !== null ||
      outcome.translateError !== null ||
      failedSources.length > 0 ||
      (outcome.translate?.failedTotal ?? 0) > 0);

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
      <button
        type="button"
        onClick={fetchNews}
        disabled={loading}
        aria-busy={loading}
        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
      >
        {loading && (
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            className="size-4 animate-spin motion-reduce:animate-none"
          >
            <path d="M12 3a9 9 0 1 0 9 9" />
          </svg>
        )}
        {loading ? phase : hasFailure ? "실패 건 다시 시도" : "뉴스 가져오기"}
      </button>

      {/* 결과는 스크린리더에도 읽히도록 live region에 둔다. */}
      <div role="status" aria-live="polite" className="max-w-md text-sm sm:text-right">
        {outcome && (
          <div className="space-y-2">
            {outcome.ingest && (
              <>
                <p className="text-slate-700">
                  지난 {outcome.ingest.windowHours}시간 기준 신규 {outcome.ingest.insertedTotal}건
                  <span className="text-slate-500">
                    {" "}
                    · 이미 저장된 기사 {outcome.ingest.duplicatesTotal}건
                  </span>
                </p>
                {outcome.ingest.sources.some((s) => s.ok && s.skippedNoDate > 0) && (
                  <p className="text-slate-500">
                    발행일이 없어 건너뜀{" "}
                    {outcome.ingest.sources.reduce((sum, s) => sum + (s.ok ? s.skippedNoDate : 0), 0)}건
                  </p>
                )}
              </>
            )}

            {outcome.translate && (
              <p className="text-slate-700">
                AI 번역·요약 {outcome.translate.succeeded}건 완료
                {outcome.translate.failed > 0 && (
                  <span className="text-red-700"> · 실패 {outcome.translate.failed}건</span>
                )}
                <span className="text-slate-500"> · Claude 호출 {outcome.translate.claudeCalls}회</span>
              </p>
            )}
            {outcome.translate && outcome.translate.numberFlagged > 0 && (
              <p className="text-amber-800">
                숫자 확인 필요 {outcome.translate.numberFlagged}건 (원문 숫자가 요약에 그대로 없음)
              </p>
            )}
            {outcome.translate && outcome.translate.remaining > 0 && (
              <p className="text-slate-500">번역 대기 {outcome.translate.remaining}건 남음</p>
            )}
            {outcome.translate && outcome.translate.failedTotal > 0 && (
              <p className="text-slate-500">
                실패 상태 {outcome.translate.failedTotal}건은 &quot;실패 건 다시 시도&quot;로 다시 처리합니다.
              </p>
            )}

            {failedSources.length > 0 && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-2 text-left text-red-700 ring-1 ring-red-200"
              >
                <p className="font-medium">실패한 소스 {failedSources.length}곳</p>
                <ul className="mt-1 space-y-0.5">
                  {failedSources.map((s) => (
                    <li key={s.source}>
                      {s.source}: {s.ok ? "" : s.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {outcome.error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-left text-red-700 ring-1 ring-red-200">
                {outcome.error}
              </p>
            )}
            {outcome.translateError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-left text-red-700 ring-1 ring-red-200">
                번역·요약 중단: {outcome.translateError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
