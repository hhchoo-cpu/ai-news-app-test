import Link from "next/link";
import { FetchNewsButton } from "./fetch-news-button";

type Variant = "no-categories" | "no-articles" | "no-articles-in-category" | "no-search-results";

const copy: Record<Variant, { title: string; description: string }> = {
  "no-categories": {
    title: "등록된 카테고리가 없습니다",
    description:
      "뉴스를 분류하려면 카테고리가 먼저 등록되어 있어야 합니다. 위의 '+ 카테고리 추가'로 등록해 주세요.",
  },
  "no-articles": {
    title: "아직 가져온 뉴스가 없습니다",
    description: "뉴스를 가져오면 한국어로 번역·요약된 카드가 여기에 표시됩니다.",
  },
  "no-articles-in-category": {
    title: "이 카테고리에 해당하는 뉴스가 없습니다",
    description: "다른 카테고리를 고르거나 전체 목록을 확인해 보세요.",
  },
  "no-search-results": {
    title: "검색어에 해당하는 뉴스가 없습니다",
    description:
      "다른 검색어를 입력하거나 검색을 해제해 보세요. 카테고리를 고른 상태라면 그 카테고리 안에서만 찾습니다.",
  },
};

export function EmptyState({
  variant,
  query = "",
  clearSearchHref = "/dashboard",
}: {
  variant: Variant;
  // no-search-results일 때 제목에 보여줄 정리된 검색어
  query?: string;
  // 검색만 해제하고 선택한 카테고리는 유지하는 주소
  clearSearchHref?: string;
}) {
  const { title: baseTitle, description } = copy[variant];
  const title =
    variant === "no-search-results" && query !== ""
      ? `‘${query}’에 해당하는 뉴스가 없습니다`
      : baseTitle;
  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center sm:py-20">
      <span
        aria-hidden
        className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-6"
        >
          <path d="M4 5h13a1 1 0 0 1 1 1v12a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V5Z" />
          <path d="M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2" />
          <path d="M8 9h6M8 13h6M8 17h3" />
        </svg>
      </span>
      <p className="mt-4 break-keep text-lg font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-sm break-keep text-[15px] leading-relaxed text-slate-600">
        {description}
      </p>
      {variant === "no-articles" && (
        <div className="mt-5">
          <FetchNewsButton />
        </div>
      )}
      {variant === "no-articles-in-category" && (
        <Link
          href="/dashboard"
          className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          전체 보기
        </Link>
      )}
      {variant === "no-search-results" && (
        <Link
          href={clearSearchHref}
          className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          검색 해제
        </Link>
      )}
    </div>
  );
}
