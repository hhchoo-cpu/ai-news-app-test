"use client";

import { useLinkStatus } from "next/link";

// <Link> 안에 두면 그 링크로 이동하는 중에만 칩 위에 펄스 오버레이를 보여준다.
// 칩 크기가 변하지 않도록 absolute로 덮는다. data-pending은 목록 흐림 처리(CSS)도 쓴다.
export function LinkPendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending}
      className="pointer-events-none absolute inset-0 hidden animate-pulse rounded-full motion-reduce:animate-none bg-slate-900/10 data-[pending=true]:block"
    />
  );
}
