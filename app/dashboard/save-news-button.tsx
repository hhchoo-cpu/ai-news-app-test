"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 노션 연결 설정 화면에서 해결할 수 있는 오류. 이때는 설정 화면 링크를 함께 보여준다(PRD F8).
const SETTINGS_ERROR_CODES = new Set(["not_connected", "reauth_required", "target_invalid"]);

type SaveError = { message: string; showSettingsLink: boolean };

const buttonClass =
  "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500";

// 뉴스 카드의 "뉴스 저장" 버튼. 저장이 끝나면 "저장됨"으로 바뀌고 비활성화된다(ui.md 4장).
// 번역·요약 전 기사는 저장하지 않는다(서버도 다시 막는다).
export function SaveNewsButton({
  articleId,
  saved: savedOnServer,
  savable,
}: {
  articleId: number;
  saved: boolean;
  savable: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [savedNow, setSavedNow] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const saved = savedOnServer || savedNow;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/notion/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok && typeof body === "object" && body !== null && "notionPageId" in body) {
        setSavedNow(true);
        router.refresh();
        return;
      }
      if (response.status === 401) {
        setError({ message: "로그인이 필요합니다. 다시 로그인해 주세요.", showSettingsLink: false });
        return;
      }
      const message =
        typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
          ? body.error
          : "노션에 저장하지 못했습니다.";
      const code = typeof body === "object" && body !== null && "code" in body ? body.code : undefined;
      setError({ message, showSettingsLink: typeof code === "string" && SETTINGS_ERROR_CODES.has(code) });
    } catch {
      setError({ message: "네트워크 오류로 저장하지 못했습니다.", showSettingsLink: false });
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <button type="button" disabled className={buttonClass}>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        저장됨
      </button>
    );
  }

  if (!savable) {
    return (
      <button type="button" disabled className={buttonClass}>
        번역 후 저장 가능
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={save} disabled={saving} aria-busy={saving} className={buttonClass}>
        {saving && (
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
        {saving ? "저장 중…" : "뉴스 저장"}
      </button>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          {error.message}
          {error.showSettingsLink && (
            <>
              {" "}
              <Link
                href="/settings/notion"
                className="font-medium underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                노션 연결 설정
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
