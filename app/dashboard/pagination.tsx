import Link from "next/link";
import { LinkPendingHint } from "./link-pending-hint";

// 터치 대상 최소 40px(min-h-10) — ui.md 6장. 카테고리 칩과 같은 pill 모양이다.
const base =
  "relative inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
const idle = `${base} border-slate-200 bg-white text-slate-700 hover:bg-emerald-50`;
const current = `${base} border-emerald-700 bg-emerald-700 text-white`;
const disabled = `${base} cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400`;

// 현재 페이지 앞뒤로 몇 쪽씩 번호를 보여줄지
const SIBLINGS = 2;

type PageItem = number | "gap";

// 항상 첫·마지막 페이지와 현재 페이지 앞뒤 SIBLINGS쪽을 보여준다.
// 보이는 번호끼리 이어지지 않으면 그 사이에 "…"를 넣고, 이어지면 "…" 없이 붙인다.
// 예) 50/100 → 1 … 48 49 [50] 51 52 … 100,  3/100 → 1 2 [3] 4 5 … 100
export function getPageItems(currentPage: number, totalPages: number): PageItem[] {
  const wanted = new Set<number>([1, totalPages]);
  for (let p = currentPage - SIBLINGS; p <= currentPage + SIBLINGS; p += 1) wanted.add(p);
  const pages = [...wanted].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const items: PageItem[] = [];
  pages.forEach((page, i) => {
    const previous = pages[i - 1];
    if (previous !== undefined && page - previous > 1) items.push("gap");
    items.push(page);
  });
  return items;
}

// 필터(?category)는 유지하고 페이지만 바꾼다. 1페이지는 ?page를 생략해 주소를 짧게 둔다.
function buildHref(page: number, categoryId: number | undefined): string {
  const params = new URLSearchParams();
  if (categoryId !== undefined) params.set("category", String(categoryId));
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/dashboard?${query}` : "/dashboard";
}

// 이동할 수 없을 때(첫/마지막 페이지)는 링크 대신 비활성 표시를 그린다.
function NavButton({
  label,
  ariaLabel,
  href,
  rel,
}: {
  label: string;
  ariaLabel: string;
  // null이면 비활성
  href: string | null;
  rel?: "prev" | "next";
}) {
  if (href === null) {
    return (
      <span aria-label={ariaLabel} aria-disabled="true" className={disabled}>
        {label}
      </span>
    );
  }
  return (
    <Link href={href} rel={rel} aria-label={ariaLabel} className={idle}>
      {label}
      <LinkPendingHint />
    </Link>
  );
}

export function Pagination({
  page,
  totalPages,
  categoryId,
}: {
  page: number;
  totalPages: number;
  categoryId: number | undefined;
}) {
  if (totalPages <= 1) return null;

  const isFirst = page <= 1;
  const isLast = page >= totalPages;

  return (
    <nav aria-label="페이지 이동" className="flex flex-wrap items-center justify-center gap-2">
      <NavButton
        label="처음"
        ariaLabel="첫 페이지"
        href={isFirst ? null : buildHref(1, categoryId)}
      />
      <NavButton
        label="이전"
        ariaLabel="이전 페이지"
        href={isFirst ? null : buildHref(page - 1, categoryId)}
        rel="prev"
      />

      {getPageItems(page, totalPages).map((item, index) =>
        item === "gap" ? (
          <span key={`gap-${index}`} aria-hidden className="px-1 text-slate-500">
            …
          </span>
        ) : (
          <Link
            key={item}
            href={buildHref(item, categoryId)}
            aria-current={item === page ? "page" : undefined}
            aria-label={`${item}페이지`}
            className={item === page ? current : idle}
          >
            {item}
            <LinkPendingHint />
          </Link>
        ),
      )}

      <NavButton
        label="다음"
        ariaLabel="다음 페이지"
        href={isLast ? null : buildHref(page + 1, categoryId)}
        rel="next"
      />
      <NavButton
        label="끝"
        ariaLabel="마지막 페이지"
        href={isLast ? null : buildHref(totalPages, categoryId)}
      />
    </nav>
  );
}
