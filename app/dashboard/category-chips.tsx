import Link from "next/link";
import type { CategoryListItem } from "@/lib/articles";
import { AddCategoryButton } from "./add-category-button";
import { buildToneMap, DEFAULT_TONE } from "./category-tone";
import { buildDashboardHref } from "./dashboard-href";
import { LinkPendingHint } from "./link-pending-hint";

// 터치 대상 최소 높이 40px(min-h-10) — ui.md 6장
const base =
  "relative inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
const idle = `${base} border-slate-200 bg-white text-slate-700 hover:bg-emerald-50`;
const selected = `${base} border-emerald-700 bg-emerald-700 text-white`;

// 필터는 URL(?category=<id>)과 서버 쿼리로 처리한다(PRD F5). 선택된 칩은 하나뿐이다.
// 검색 중(?q)에 칩을 바꾸면 검색어는 유지하고 1페이지부터 보여준다.
// 칩 앞의 색 점은 카테고리 구분용 장식이며, 이름은 항상 텍스트로 표시한다.
export function CategoryChips({
  categories,
  selectedId,
  query,
}: {
  categories: CategoryListItem[];
  selectedId: number | undefined;
  query: string;
}) {
  const tones = buildToneMap(categories);

  return (
    <nav aria-label="카테고리" className="flex flex-wrap items-center gap-2">
      <Link
        href={buildDashboardHref({ query })}
        aria-current={selectedId === undefined ? "true" : undefined}
        className={selectedId === undefined ? selected : idle}
      >
        전체
        <LinkPendingHint />
      </Link>
      {categories.map((category) => {
        const isSelected = category.id === selectedId;
        const tone = tones.get(category.id) ?? DEFAULT_TONE;
        return (
          <Link
            key={category.id}
            href={buildDashboardHref({ categoryId: category.id, query })}
            aria-current={isSelected ? "true" : undefined}
            className={isSelected ? selected : idle}
          >
            <span
              aria-hidden
              className={`mr-2 size-2 rounded-full ${isSelected ? "bg-white/80" : tone.dot}`}
            />
            {category.name}
            <LinkPendingHint />
          </Link>
        );
      })}
      {/* 맨 끝의 추가 버튼 (ui.md 3.3). 칩과 구별되도록 점선 테두리다. */}
      <AddCategoryButton />
    </nav>
  );
}
