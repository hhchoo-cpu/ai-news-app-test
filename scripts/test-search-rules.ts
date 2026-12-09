// 키워드 검색 입력 규칙(lib/search-rules.ts)과 대시보드 주소(app/dashboard/dashboard-href.ts) 단위 확인.
// 테스트 러너가 없어 node:assert로 직접 돌린다.
// 실행: npx tsx scripts/test-search-rules.ts
import assert from "node:assert/strict";
import { buildDashboardHref } from "../app/dashboard/dashboard-href";
import {
  parseSearchQuery,
  SEARCH_QUERY_MAX,
  SEARCH_TERMS_MAX,
  toContainsPattern,
} from "../lib/search-rules";

let failures = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

test("문자열이 아니거나 비어 있으면 검색하지 않는다", () => {
  for (const raw of [undefined, null, 3, ["a", "b"], "", "   ", "\n\t"]) {
    assert.deepEqual(parseSearchQuery(raw), { query: "", terms: [] });
  }
});

test("앞뒤 공백·줄바꿈·연속 공백을 정리하고 단어로 나눈다", () => {
  assert.deepEqual(parseSearchQuery("  OpenAI \n\t 투자  "), {
    query: "OpenAI 투자",
    terms: ["OpenAI", "투자"],
  });
});

test("제어 문자는 제거한다", () => {
  assert.deepEqual(parseSearchQuery("Ope\u0000nAI"), { query: "OpenAI", terms: ["OpenAI"] });
});

test("같은 단어는 대소문자를 무시하고 한 번만 둔다 (첫 표기 유지)", () => {
  assert.deepEqual(parseSearchQuery("AI ai Ai 칩"), { query: "AI 칩", terms: ["AI", "칩"] });
});

test("숫자·기호 표기는 바꾸지 않는다", () => {
  assert.deepEqual(parseSearchQuery("$320 million 3.5%"), {
    query: "$320 million 3.5%",
    terms: ["$320", "million", "3.5%"],
  });
});

test(`검색어는 ${SEARCH_QUERY_MAX}자(코드 포인트)까지만 쓴다`, () => {
  const r = parseSearchQuery("가".repeat(SEARCH_QUERY_MAX + 20));
  assert.equal(Array.from(r.query).length, SEARCH_QUERY_MAX);
  // 이모지(서로게이트 쌍)가 반쪽으로 잘리지 않는다
  const emoji = parseSearchQuery("😀".repeat(SEARCH_QUERY_MAX + 1));
  assert.equal(Array.from(emoji.query).length, SEARCH_QUERY_MAX);
  assert.ok(!/[\ud800-\udbff]$/.test(emoji.query));
});

test(`단어는 ${SEARCH_TERMS_MAX}개까지만 쓰고, 화면 검색어도 실제 찾은 단어와 같다`, () => {
  const words = Array.from({ length: SEARCH_TERMS_MAX + 3 }, (_, i) => `w${i}`);
  const r = parseSearchQuery(words.join(" "));
  assert.equal(r.terms.length, SEARCH_TERMS_MAX);
  assert.deepEqual(r.terms, words.slice(0, SEARCH_TERMS_MAX));
  assert.equal(r.query, r.terms.join(" "));
});

test("LIKE 특수 문자(\\ % _)는 글자 그대로 찾도록 이스케이프한다", () => {
  assert.equal(toContainsPattern("OpenAI"), "%OpenAI%");
  assert.equal(toContainsPattern("50%"), "%50\\%%");
  assert.equal(toContainsPattern("gpt_5"), "%gpt\\_5%");
  assert.equal(toContainsPattern("a\\b"), "%a\\\\b%");
});

test("대시보드 주소: 빈 값과 1페이지는 생략한다", () => {
  assert.equal(buildDashboardHref({}), "/dashboard");
  assert.equal(buildDashboardHref({ query: "", page: 1 }), "/dashboard");
  assert.equal(buildDashboardHref({ categoryId: 3 }), "/dashboard?category=3");
});

test("대시보드 주소: 카테고리·검색어·페이지를 함께 담고 검색어를 인코딩한다", () => {
  assert.equal(
    buildDashboardHref({ categoryId: 3, query: "OpenAI 투자&x", page: 2 }),
    "/dashboard?category=3&q=OpenAI+%ED%88%AC%EC%9E%90%26x&page=2",
  );
  const back = new URLSearchParams("category=3&q=OpenAI+%ED%88%AC%EC%9E%90%26x&page=2");
  assert.equal(back.get("q"), "OpenAI 투자&x");
});

if (failures > 0) {
  console.log(`\n${failures}개 실패`);
  process.exit(1);
}
console.log("\n모두 통과");
