// 키워드 검색 입력 규칙. 대시보드 검색창(클라이언트)과 서버 쿼리(lib/articles.ts)가 같은 규칙을 쓰도록
// server-only가 아닌 파일에 둔다. 서버는 주소(?q=)로 들어온 값을 이 규칙으로 다시 정리한다.

// 검색어 최대 길이(정리 후 글자 수). 입력창 maxLength와 같다.
export const SEARCH_QUERY_MAX = 100;
// 띄어쓰기로 나눈 단어 수 상한. 단어마다 조건이 붙으므로 쿼리가 지나치게 커지지 않게 막는다.
export const SEARCH_TERMS_MAX = 10;

export type SearchQuery = {
  // 화면·주소에 다시 쓰는 정리된 검색어. 검색하지 않으면 빈 문자열이다.
  query: string;
  // 모든 단어가 들어 있는 기사만 찾는다(AND). 중복 단어는 한 번만 둔다(대소문자 무시).
  terms: string[];
};

// 줄바꿈·탭·연속 공백을 공백 하나로 합치고 앞뒤를 자른다. 제어 문자는 제거한다.
function toSingleLine(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// 주소의 ?q 값은 없거나 배열일 수도 있다. 문자열이 아니면 검색하지 않는다.
export function parseSearchQuery(raw: unknown): SearchQuery {
  if (typeof raw !== "string") return { query: "", terms: [] };

  // 글자 단위(코드 포인트)로 자른다. 이모지 같은 서로게이트 쌍이 반쪽으로 잘리지 않게 한다.
  const cleaned = Array.from(toSingleLine(raw)).slice(0, SEARCH_QUERY_MAX).join("").trim();
  if (cleaned === "") return { query: "", terms: [] };

  const seen = new Set<string>();
  const terms: string[] = [];
  for (const word of cleaned.split(" ")) {
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(word);
    if (terms.length === SEARCH_TERMS_MAX) break;
  }
  // 화면에 보이는 검색어가 실제로 찾은 단어와 같도록, 중복을 빼고 상한까지 자른 단어로 다시 만든다.
  return { query: terms.join(" "), terms };
}

// LIKE 패턴에서 특수 의미가 있는 \ % _ 를 글자 그대로 찾도록 이스케이프하고 부분 일치(%…%)로 감싼다.
// PostgreSQL의 LIKE/ILIKE 기본 이스케이프 문자는 \ 다.
export function toContainsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
