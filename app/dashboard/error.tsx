"use client";

import { useEffect } from "react";

// 대시보드 조회 중 오류(DB 연결 실패 등)가 나면 이 화면을 보여준다.
// 오류 상세(연결 정보 포함 가능)는 화면에 싣지 않고, 서버 로그와 맞춰 볼 digest만 남긴다.
export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
    console.error("대시보드 로딩 실패", digest ?? "");
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div
        role="alert"
        className="rounded-xl bg-red-50 p-5 text-red-700 ring-1 ring-red-200"
      >
        <p className="text-lg font-semibold">뉴스를 불러오지 못했습니다</p>
        <p className="mt-1 break-keep text-[15px] leading-relaxed">
          일시적인 문제일 수 있습니다. 잠시 후 다시 시도해 주세요. 문제가 계속되면 관리자에게 문의해 주세요.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          다시 시도
        </button>
      </div>
    </main>
  );
}
