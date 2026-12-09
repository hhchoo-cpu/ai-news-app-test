// 노션 저장 값 만들기·도구 결과 해석 검증(네트워크·DB 없음).
// 실행: npx tsx --conditions=react-server scripts/test-notion-mapping.ts
import {
  createdPageIdFromResult,
  findSchemaProblems,
  normalizeNotionId,
  NotionTargetError,
  pageIdFromUrl,
  pageIdsFromQueryResult,
  parseDatabaseFetch,
  toNotionProperties,
  toolResultText,
} from "@/lib/notion/mapping";

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}
function throws(fn: () => unknown, type: new (...args: never[]) => Error): boolean {
  try {
    fn();
    return false;
  } catch (e) {
    return e instanceof type;
  }
}

// ── 속성 만들기 ──
const article = {
  titleKo: "오픈AI, $320 million 투자 유치…기업가치 12.5% 상승",
  summaryKo: "오픈AI가 $320 million을 유치했다. 2026년 3분기 매출은 1,234억 원이다. 직원 수는 4,500명이다.",
  categoryName: "기업·투자",
  originalTitle: "OpenAI raises $320 million at 12.5% higher valuation",
  url: "https://techcrunch.com/2026/12/07/openai-raise/",
  source: "TechCrunch",
  // UTC 2026-12-07 16:30 = 한국 시간 2026-12-08 01:30 → 카드와 같이 2026-12-08이어야 한다.
  publishedAt: new Date("2026-12-07T16:30:00Z"),
  numberCheckFlag: true,
};
const props = toNotionProperties(article);
check("제목은 한국어 제목 그대로", props["제목"] === article.titleKo);
check("요약은 숫자 포함 문자열 그대로", props["요약"] === article.summaryKo);
check("원문 제목 그대로", props["원문 제목"] === article.originalTitle);
check("원문 URL 그대로", props["원문 URL"] === article.url);
check("출처", props["출처"] === "TechCrunch");
check("카테고리", props["카테고리"] === "기업·투자");
check("발행일은 한국 시간 날짜", props["date:발행일:start"] === "2026-12-08", String(props["date:발행일:start"]));
check("발행일은 날짜만(시간 없음)", props["date:발행일:is_datetime"] === 0);
check("AI 번역·요약 체크", props["AI 번역·요약"] === "__YES__");
check("숫자 확인 필요 = 플래그", props["숫자 확인 필요"] === "__YES__");
check(
  "숫자 확인 필요 없음",
  toNotionProperties({ ...article, numberCheckFlag: false })["숫자 확인 필요"] === "__NO__",
);
const noDate = toNotionProperties({ ...article, publishedAt: null });
check("발행일 없으면 날짜를 만들지 않음", !("date:발행일:start" in noDate) && !("date:발행일:is_datetime" in noDate));

// ── 데이터베이스 읽기 결과 해석 ── (notion-fetch 실제 응답 형식을 줄인 것)
const state = {
  name: "AI 뉴스",
  schema: {
    "AI 번역·요약": { name: "AI 번역·요약", type: "checkbox" },
    발행일: { name: "발행일", type: "date" },
    "숫자 확인 필요": { name: "숫자 확인 필요", type: "checkbox" },
    요약: { name: "요약", type: "text" },
    "원문 URL": { name: "원문 URL", type: "url" },
    "원문 제목": { name: "원문 제목", type: "text" },
    제목: { name: "제목", type: "title" },
    출처: { name: "출처", type: "select", options: [{ name: "TechCrunch" }, { name: "The Verge" }] },
    카테고리: { name: "카테고리", type: "text" },
  },
  url: "collection://11111111-2222-4333-8444-555555555555",
};
const fetchRaw = JSON.stringify({
  metadata: { type: "database" },
  title: "AI 뉴스",
  url: "https://app.notion.com/p/9f8e7d6c5b4a49382716a5b4c3d2e1f0?pvs=204",
  text: `<database url="https://app.notion.com/p/9f8e7d6c5b4a49382716a5b4c3d2e1f0" inline="false">
<data-sources>
<data-source url="collection://11111111-2222-4333-8444-555555555555">
<data-source-state>
${JSON.stringify(state)}
</data-source-state>
<sqlite-table>CREATE TABLE IF NOT EXISTS "collection://11111111-2222-4333-8444-555555555555" (url TEXT UNIQUE)</sqlite-table>
</data-source>
</data-sources>
</database>`,
});
const info = parseDatabaseFetch(fetchRaw);
check("data source ID", info.dataSourceId === "11111111-2222-4333-8444-555555555555", info.dataSourceId);
check("데이터베이스 제목", info.title === "AI 뉴스");
check("필요한 속성이 모두 맞으면 문제 없음", findSchemaProblems(info.schema).length === 0);

const wrongSchema = { ...info.schema, 출처: "text" } as Record<string, string>;
delete wrongSchema["원문 URL"];
const problems = findSchemaProblems(wrongSchema);
check("빠진 속성·형식 불일치를 찾음", problems.length === 2, problems.join(" / "));

check(
  "data source가 2개면 거부",
  throws(
    () =>
      parseDatabaseFetch(
        JSON.stringify({
          metadata: { type: "database" },
          text: "collection://11111111-2222-4333-8444-555555555555 collection://11111111-2222-3333-4444-555555555555",
        }),
      ),
    NotionTargetError,
  ),
);
check(
  "데이터베이스가 아니면 거부",
  throws(() => parseDatabaseFetch(JSON.stringify({ metadata: { type: "page" }, text: "" })), NotionTargetError),
);

// ── ID 해석 ──
check("32자리 ID 정규화", normalizeNotionId("9F8E7D6C5B4A49382716A5B4C3D2E1F0") === "9f8e7d6c-5b4a-4938-2716-a5b4c3d2e1f0");
check("ID가 아니면 null", normalizeNotionId("not-an-id") === null);
check(
  "app.notion.com/p/ 주소",
  pageIdFromUrl("https://app.notion.com/p/9f8e7d6c5b4a49382716a5b4c3d2e1f0?pvs=204") === "9f8e7d6c-5b4a-4938-2716-a5b4c3d2e1f0",
);
check(
  "notion.so 제목-ID 주소",
  pageIdFromUrl("https://www.notion.so/OpenAI-raises-9f8e7d6c5b4a49382716a5b4c3d2e1f0") ===
    "9f8e7d6c-5b4a-4938-2716-a5b4c3d2e1f0",
);
check("노션 주소가 아니면 null", pageIdFromUrl("https://example.com/9f8e7d6c5b4a49382716a5b4c3d2e1f0") === null);

check(
  "조회 결과 행 ID",
  JSON.stringify(
    pageIdsFromQueryResult(
      JSON.stringify({
        results: [{ url: "https://app.notion.com/p/aaaaaaaabbbbccccddddeeeeeeeeeeee", "원문 URL": "https://x" }],
        has_more: false,
      }),
    ),
  ) === JSON.stringify(["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"]),
);
check("조회 결과 없음", pageIdsFromQueryResult(JSON.stringify({ results: [], has_more: false })).length === 0);
check("조회 결과 형식이 다르면 오류", throws(() => pageIdsFromQueryResult("oops"), Error));

check(
  "생성 결과 pages[0].id",
  createdPageIdFromResult(JSON.stringify({ pages: [{ id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", url: "x" }] })) ===
    "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
);
check(
  "생성 결과 pages[0].url",
  createdPageIdFromResult(JSON.stringify({ pages: [{ url: "https://app.notion.com/p/aaaaaaaabbbbccccddddeeeeeeeeeeee" }] })) ===
    "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
);
check("생성 결과 형식을 모르면 null(추측하지 않음)", createdPageIdFromResult("Created 1 page") === null);
check(
  "생성 결과에 페이지가 2개면 null",
  createdPageIdFromResult(JSON.stringify({ pages: [{ id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" }, { id: "aaaaaaaa-bbbb-cccc-dddd-ffffffffffff" }] })) === null,
);

check(
  "도구 결과 text 이어 붙이기",
  toolResultText([{ type: "text", text: "a" }, { type: "image", data: "x" }, { type: "text", text: "b" }]) === "a\nb",
);

console.log(failed === 0 ? "\n모두 통과" : `\n실패 ${failed}건`);
process.exit(failed === 0 ? 0 : 1);
