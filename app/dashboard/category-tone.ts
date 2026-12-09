// 카테고리 색 (ui.md 2장). Tailwind는 클래스 문자열을 정적으로 찾으므로 전체 클래스명을 그대로 적는다.
// 호박색·빨강은 경고·오류 전용이라 여기에 쓰지 않는다.
export type Tone = { badge: string; dot: string };

const PALETTE: Tone[] = [
  { badge: "bg-emerald-50 text-emerald-800", dot: "bg-emerald-500" },
  { badge: "bg-green-50 text-green-800", dot: "bg-green-500" },
  { badge: "bg-lime-50 text-lime-800", dot: "bg-lime-500" },
  { badge: "bg-teal-50 text-teal-800", dot: "bg-teal-500" },
  { badge: "bg-cyan-50 text-cyan-800", dot: "bg-cyan-500" },
];

const FALLBACK_TONE: Tone = { badge: "bg-slate-100 text-slate-700", dot: "bg-slate-400" };

export const DEFAULT_TONE = PALETTE[0];

// 목록 순서(sortOrder)대로 색을 돌려 쓰고, "기타"(isFallback)는 항상 슬레이트다.
export function buildToneMap(
  categories: { id: number; isFallback: boolean }[],
): Map<number, Tone> {
  const map = new Map<number, Tone>();
  let index = 0;
  for (const category of categories) {
    map.set(category.id, category.isFallback ? FALLBACK_TONE : PALETTE[index++ % PALETTE.length]);
  }
  return map;
}
