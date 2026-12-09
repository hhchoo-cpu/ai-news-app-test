// 뉴스 소스(PRD 3장). 피드 목록은 코드 상수로 관리한다.
// source 값은 articles.source에 그대로 저장되어 카드의 출처 표기가 된다.
export const FEEDS = [
  {
    source: "TechCrunch",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
  },
  {
    source: "The Verge",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
  },
] as const;

export type Feed = (typeof FEEDS)[number];

// 수집 범위: 요청 시각 기준 지난 24시간 (PRD F2)
export const FETCH_WINDOW_HOURS = 24;
