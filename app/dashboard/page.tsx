import type { Metadata } from "next";
import { Suspense } from "react";
import {
  countArticles,
  getArticleStats,
  listArticles,
  listCategories,
  PAGE_SIZE,
} from "@/lib/articles";
import { ArticleCard, ArticleCardSkeleton } from "./article-card";
import { buildToneMap, DEFAULT_TONE } from "./category-tone";
import { parseSearchQuery } from "@/lib/search-rules";
import { CategoryChips } from "./category-chips";
import { buildDashboardHref } from "./dashboard-href";
import { EmptyState } from "./empty-state";
import { FetchNewsButton } from "./fetch-news-button";
import { formatDate } from "./format";
import { Pagination } from "./pagination";
import { requireUserId } from "./require-user";
import { SearchBar } from "./search-bar";

export const metadata: Metadata = {
  title: "AI 뉴스 | AI 뉴스 수집기",
};

const gridClass = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5";
const statChipClass =
  "inline-flex min-h-8 items-center rounded-full bg-white/80 px-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200";

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      {/* 히어로: 제목은 정적이라 즉시 보이고, 통계 칩만 요청 시점에 스트리밍한다(ui.md 3.2). */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-emerald-50 via-green-50/60 to-white p-6 sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-12 size-48 rounded-full bg-emerald-200/40 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">AI 뉴스</h1>
            <p className="mt-1 break-keep text-slate-600">
              해외 AI 뉴스를 한국어로 번역·요약한 목록입니다
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Suspense
                fallback={
                  <>
                    <div aria-hidden className="skeleton h-8 w-32 rounded-full bg-slate-200" />
                    <div aria-hidden className="skeleton h-8 w-40 rounded-full bg-slate-200" />
                  </>
                }
              >
                <HeroStats />
              </Suspense>
            </div>
          </div>
          <FetchNewsButton />
        </div>
      </section>

      {/* 로그인 확인·DB 조회는 요청 시점 데이터라 Suspense 안에서 스트리밍한다. */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// 값은 DB에서 센 실제 값만 보여준다. 추정·가공하지 않는다.
async function HeroStats() {
  await requireUserId();
  const { total, latestPublishedAt } = await getArticleStats();
  return (
    <>
      <span className={statChipClass}>수집된 기사 {total}건</span>
      {latestPublishedAt && (
        <span className={statChipClass}>최근 발행 {formatDate(latestPublishedAt)}</span>
      )}
    </>
  );
}

// 처음 로딩 중 화면: 칩 줄과 카드 6개 스켈레톤(ui.md 5장). 스크린리더에는 상태 문구만 읽힌다.
function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">뉴스를 불러오는 중입니다</span>
      <div aria-hidden className="flex flex-col gap-3 lg:flex-row lg:justify-between lg:gap-4">
        <div className="flex flex-wrap gap-2 lg:flex-1">
          {[16, 24, 24, 24, 28, 14].map((w, i) => (
            <div
              key={i}
              className="skeleton h-10 rounded-full bg-slate-200"
              style={{ width: `${w * 4}px` }}
            />
          ))}
        </div>
        <div className="skeleton h-10 w-full rounded-lg bg-slate-200 lg:w-80 lg:shrink-0" />
      </div>
      <div aria-hidden className={gridClass}>
        {Array.from({ length: 6 }, (_, i) => (
          <ArticleCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard">["searchParams"];
}) {
  await requireUserId();

  const { category, page: pageParam, q } = await searchParams;
  // 주소로 들어온 검색어는 서버에서 다시 정리한다(길이·단어 수 제한, 공백 정리).
  const { query, terms } = parseSearchQuery(q);
  const requestedId =
    typeof category === "string" && /^\d+$/.test(category) ? Number(category) : undefined;
  // 숫자가 아니거나 1 미만이면 1페이지로 본다.
  const requestedPage =
    typeof pageParam === "string" && /^\d+$/.test(pageParam) ? Math.max(1, Number(pageParam)) : 1;

  const categories = await listCategories();
  // 존재하지 않는 카테고리 값은 무시하고 전체를 보여준다.
  const selectedId = categories.some((c) => c.id === requestedId) ? requestedId : undefined;

  // 범위를 넘는 페이지(기사가 줄었거나 주소를 직접 고친 경우)는 마지막 페이지로 맞춘다.
  const filter = { categoryId: selectedId, terms };
  const total = await countArticles(filter);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const items = await listArticles(filter, page);
  const tones = buildToneMap(categories);

  const emptyVariant =
    categories.length === 0
      ? "no-categories"
      : query !== ""
        ? "no-search-results"
        : selectedId === undefined
          ? "no-articles"
          : "no-articles-in-category";

  return (
    // 칩을 눌러 이동하는 중(data-pending=true)에는 목록을 흐리게 해 갱신 중임을 알린다.
    <div className="group/dash space-y-6">
      {/* 카테고리가 0개여도 줄을 보여 준다. 그래야 추가 버튼으로 첫 카테고리를 만들 수 있다. */}
      {/* 칩 줄 + 키워드 검색. lg 이상에서는 검색창을 칩 줄 오른쪽 끝에 고정 너비로 두고,
          칩이 많으면 칩만 왼쪽에서 줄바꿈한다. 그보다 좁으면 검색창을 칩 아래 전체 너비로 내린다. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
        <div className="min-w-0 lg:flex-1">
          <CategoryChips categories={categories} selectedId={selectedId} query={query} />
        </div>
        <div className="w-full lg:w-80 lg:shrink-0">
          {/* 선택한 카테고리 안에서 찾는다. */}
          <SearchBar query={query} categoryId={selectedId} />
        </div>
      </div>

      <div className="space-y-6 transition-opacity group-has-[[data-pending=true]]/dash:opacity-60">
        {items.length === 0 ? (
          <EmptyState
            variant={emptyVariant}
            query={query}
            clearSearchHref={buildDashboardHref({ categoryId: selectedId })}
          />
        ) : (
          <>
            {/* N은 카테고리·검색 조건에 맞는 전체 건수이며 DB에서 센 값이다. */}
            <p role="status" className="break-keep text-sm text-slate-500">
              {query !== "" && (
                <>
                  <span className="font-medium text-slate-700">‘{query}’</span> 검색 결과 ·{" "}
                </>
              )}
              총 {total}건 · {page}/{totalPages}페이지
            </p>
            <div className={gridClass}>
              {/* 정렬은 최신순이므로 1페이지의 첫 번째 기사가 가장 최신이다. 그 카드에만 "최신" 뱃지를 단다. */}
              {items.map((article, index) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  tone={tones.get(article.categoryId) ?? DEFAULT_TONE}
                  latest={page === 1 && index === 0}
                />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} categoryId={selectedId} query={query} />
          </>
        )}
      </div>
    </div>
  );
}
