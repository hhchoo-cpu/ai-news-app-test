"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useTransition } from "react";
import { parseSearchQuery, SEARCH_QUERY_MAX } from "@/lib/search-rules";
import { buildDashboardHref } from "./dashboard-href";

// 입력창·× ·[검색]을 테두리 하나로 묶은 상자. 입력창에 키보드 포커스가 있으면 상자 전체에 포커스 링을 그린다.
// 버튼은 상자 높이(min-h-10 = 40px)를 그대로 채워 터치 대상 최소 높이(ui.md 6장)를 지킨다.
const boxClass =
  "flex min-h-10 w-full items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-emerald-600";
// 브라우저 기본 지우기(×) 버튼은 글자만 지우고 검색은 그대로라 헷갈리므로 숨긴다. 대신 아래 × 링크를 쓴다.
const inputClass =
  "min-w-0 flex-1 bg-transparent px-3 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:appearance-none";
const clearClass =
  "inline-flex w-10 shrink-0 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600";
const submitClass =
  "inline-flex shrink-0 items-center justify-center bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white";

// 키워드 검색창. [검색] 버튼이나 Enter로 제출하면 주소(?q=)를 바꾸고, 목록은 서버 쿼리로 다시 그린다.
// 선택한 카테고리(?category)는 유지하고 1페이지부터 보여준다. 빈 검색어로 제출하면 검색을 해제한다.
// 입력은 lib/search-rules.ts 규칙으로 정리하며, 서버도 주소 값을 같은 규칙으로 다시 정리한다.
export function SearchBar({
  query,
  categoryId,
}: {
  // 서버가 정리한 현재 검색어. 비어 있으면 검색하지 않는 상태다.
  query: string;
  categoryId: number | undefined;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const inputId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("q");
    const next = parseSearchQuery(raw);
    startTransition(() => {
      router.push(buildDashboardHref({ categoryId, query: next.query }));
    });
  }

  return (
    // JS가 없을 때도 GET 제출로 같은 주소가 되도록 action·hidden 값을 둔다.
    <form role="search" action="/dashboard" method="get" onSubmit={submit}>
      {categoryId !== undefined && <input type="hidden" name="category" value={categoryId} />}
      <label htmlFor={inputId} className="sr-only">
        뉴스 키워드 검색 (한국어 제목·요약·원문 제목, 띄어쓰기로 여러 단어)
      </label>
      <div className={boxClass}>
        {/* key: 칩·검색 해제 등으로 주소의 검색어가 바뀌면 입력값도 그 값으로 다시 맞춘다. */}
        <input
          key={query}
          id={inputId}
          type="search"
          name="q"
          defaultValue={query}
          maxLength={SEARCH_QUERY_MAX}
          enterKeyHint="search"
          autoComplete="off"
          placeholder="뉴스 검색"
          className={inputClass}
        />
        {query !== "" && (
          <Link
            href={buildDashboardHref({ categoryId })}
            aria-label="검색 해제"
            title="검색 해제"
            className={clearClass}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="size-4"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Link>
        )}
        <button type="submit" aria-busy={isPending} className={submitClass}>
          검색
        </button>
      </div>
      {/* 검색 결과를 불러오는 동안 목록을 흐리게 한다(page.tsx의 data-pending 규칙). */}
      <span hidden data-pending={isPending} />
    </form>
  );
}
