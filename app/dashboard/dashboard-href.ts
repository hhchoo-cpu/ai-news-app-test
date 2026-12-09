// 대시보드 주소: /dashboard?category=<id>&q=<검색어>&page=<n>
// 카테고리 칩·검색창·페이지 이동이 서로의 값을 잃지 않도록 주소를 한곳에서 만든다.
// 빈 값과 1페이지는 생략해 주소를 짧게 둔다.
export function buildDashboardHref({
  categoryId,
  query,
  page,
}: {
  categoryId?: number;
  query?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (categoryId !== undefined) params.set("category", String(categoryId));
  if (query) params.set("q", query);
  if (page !== undefined && page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/dashboard?${search}` : "/dashboard";
}
