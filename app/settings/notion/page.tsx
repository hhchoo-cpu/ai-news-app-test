import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { formatDate } from "@/lib/format-date";
import { getTargetDatabaseId } from "@/lib/notion/config";
import { getConnectionStatus, type NotionConnectionState } from "@/lib/notion/connection";
import { requireUserId } from "../../dashboard/require-user";
import { DisconnectButton } from "./disconnect-button";

export const metadata: Metadata = {
  title: "노션 연결 | AI 뉴스 수집기",
};

const STATE_LABEL: Record<NotionConnectionState, string> = {
  connected: "연결됨",
  not_connected: "연결 안 됨",
  pending: "승인 진행 중",
  reauth_required: "다시 연결 필요",
};

// 주소의 코드만 보고 고정 문구를 고른다. 주소의 글자를 화면에 그대로 옮기지 않는다.
const ERROR_MESSAGE: Record<string, string> = {
  connect_failed: "노션 연결을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  state_mismatch: "승인 요청을 확인할 수 없습니다. 연결을 처음부터 다시 시도해 주세요.",
  denied: "노션에서 승인을 거부했습니다.",
  authorize_failed: "노션 승인을 마치지 못했습니다. 연결을 처음부터 다시 시도해 주세요.",
  disconnect_failed: "연결을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

const primaryButton =
  "inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-5 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

export default function NotionSettingsPage({ searchParams }: PageProps<"/settings/notion">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/dashboard"
        className="inline-flex min-h-10 items-center text-sm font-medium text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        ← 뉴스 목록으로
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">노션 연결</h1>
        <p className="mt-1 break-keep text-slate-600">
          뉴스 카드의 &quot;뉴스 저장&quot; 버튼이 이 연결로 노션 데이터베이스에 저장합니다. 팀이 함께 쓰는 연결 1개입니다.
        </p>
      </div>
      <Suspense
        fallback={<div aria-hidden className="skeleton h-48 rounded-xl border border-slate-200 bg-slate-200" />}
      >
        <NotionSettingsContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NotionSettingsContent({
  searchParams,
}: {
  searchParams: PageProps<"/settings/notion">["searchParams"];
}) {
  await requireUserId();
  await io();
  const params = await searchParams;
  const status = await getConnectionStatus();
  const envDatabaseId = getTargetDatabaseId();

  const errorCode = typeof params.error === "string" ? params.error : undefined;
  const errorMessage = errorCode ? (ERROR_MESSAGE[errorCode] ?? "노션 연결 중 오류가 발생했습니다.") : null;
  const justConnected = params.connected === "1" && status.state === "connected";
  const justDisconnected = params.disconnected === "1" && status.state === "not_connected";
  const targetProblem = status.state === "connected" && !status.dataSourceId;

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="space-y-2 text-sm">
        {justConnected && !targetProblem && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800 ring-1 ring-emerald-200">
            노션이 연결되었습니다. 이제 뉴스 카드에서 저장할 수 있습니다.
          </p>
        )}
        {justDisconnected && (
          <p className="rounded-lg bg-slate-100 px-3 py-2 text-slate-700">노션 연결을 해제했습니다.</p>
        )}
      </div>
      {errorMessage && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          {errorMessage}
        </p>
      )}
      {targetProblem && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          {params.target === "invalid"
            ? "노션은 연결됐지만 저장할 데이터베이스의 속성이 맞지 않습니다. 서버 로그에서 빠진 속성을 확인해 주세요."
            : "노션은 연결됐지만 저장할 데이터베이스를 아직 확인하지 못했습니다. 첫 저장 때 다시 확인합니다."}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-medium text-slate-500">상태</dt>
          <dd>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                status.state === "connected"
                  ? "bg-emerald-50 text-emerald-800"
                  : status.state === "reauth_required"
                    ? "bg-red-50 text-red-700 ring-1 ring-red-200"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {STATE_LABEL[status.state]}
            </span>
          </dd>

          <dt className="font-medium text-slate-500">저장할 데이터베이스</dt>
          <dd className="break-all text-slate-900">
            {status.databaseId ? (
              <a
                href={`https://www.notion.so/${status.databaseId.replaceAll("-", "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {status.databaseTitle ?? status.databaseId}
              </a>
            ) : envDatabaseId ? (
              <span className="text-slate-600">연결 후 확인 (NOTION_DATABASE_ID: {envDatabaseId})</span>
            ) : (
              <span className="text-red-700">NOTION_DATABASE_ID가 설정되지 않았습니다.</span>
            )}
          </dd>

          {status.connectedAt && (
            <>
              <dt className="font-medium text-slate-500">연결한 날짜</dt>
              <dd className="text-slate-900">{formatDate(status.connectedAt)}</dd>
            </>
          )}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {status.state === "connected" ? (
            <DisconnectButton />
          ) : (
            <form action="/api/notion/connect" method="post">
              <button type="submit" className={primaryButton}>
                {status.state === "reauth_required" ? "노션 다시 연결" : "노션 연결하기"}
              </button>
            </form>
          )}
        </div>
        {status.state !== "connected" && (
          <p className="mt-3 break-keep text-sm text-slate-600">
            노션 승인 화면에서 저장할 데이터베이스가 있는 워크스페이스를 고르고, 그 데이터베이스에 접근을 허용해 주세요.
          </p>
        )}
      </section>
    </div>
  );
}
