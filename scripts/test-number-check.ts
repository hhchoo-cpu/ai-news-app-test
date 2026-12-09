// 숫자 검증(lib/ai/number-check.ts) 단위 확인. 테스트 러너가 없어 node:assert로 직접 돌린다.
// 실행: npx tsx scripts/test-number-check.ts
import assert from "node:assert/strict";
import { checkNumbers, extractNumberTokens } from "../lib/ai/number-check";

type Case = {
  name: string;
  original: { title: string; excerpt: string };
  translated: { titleKo: string; summaryKo: string };
  flagged: boolean;
  missing?: string[];
};

const cases: Case[] = [
  {
    name: "원문 표기 그대로 유지하면 통과",
    original: {
      title: "Startup raises $320 million",
      excerpt: "The round values the company at $2.1 billion, up 15% from last year.",
    },
    translated: {
      titleKo: "스타트업, $320 million 조달",
      summaryKo: "이번 라운드는 기업가치를 $2.1 billion으로 평가했으며 지난해보다 15% 높다.",
    },
    flagged: false,
  },
  {
    name: "단위를 한국어로 환산하면 플래그",
    original: { title: "Startup raises $320 million", excerpt: "" },
    translated: { titleKo: "스타트업, 3억 2천만 달러 조달", summaryKo: "투자를 유치했다." },
    flagged: true,
    missing: ["$320 million"],
  },
  {
    name: "요약에서 숫자를 빠뜨리면 플래그 (PRD 샘플의 3% 누락 사례)",
    original: { title: "Rates move", excerpt: "Shares fell 3% after the report." },
    translated: { titleKo: "금리 변동", summaryKo: "보고서 이후 주가가 하락했다." },
    flagged: true,
    missing: ["3%"],
  },
  {
    name: "제목에만 숫자가 있어도 제목+요약 전체에서 찾는다",
    original: { title: "GPT-5.2 launches", excerpt: "" },
    translated: { titleKo: "GPT-5.2 출시", summaryKo: "새 모델이 공개됐다." },
    flagged: false,
  },
  {
    name: "천단위 구분자와 소수점",
    original: { title: "", excerpt: "Revenue was 1,250,000 units and 3.5 points." },
    translated: { titleKo: "실적", summaryKo: "매출은 1,250,000 units, 3.5 points였다." },
    flagged: false,
  },
  {
    name: "짧은 숫자가 다른 숫자의 일부로만 있으면 일치로 보지 않는다 (3 vs 2026)",
    original: { title: "", excerpt: "Three of the 3 firms joined." },
    translated: { titleKo: "참여", summaryKo: "2026년에 참여했다." },
    flagged: true,
    missing: ["3"],
  },
  {
    name: "3.5 안의 3은 일치로 보지 않는다",
    original: { title: "", excerpt: "A 3 point gain." },
    translated: { titleKo: "상승", summaryKo: "3.5포인트 상승했다." },
    flagged: true,
    missing: ["3"],
  },
  {
    name: "숫자가 없는 기사는 플래그 없음",
    original: { title: "Company updates product", excerpt: "New features arrive." },
    translated: { titleKo: "제품 업데이트", summaryKo: "새 기능이 추가된다." },
    flagged: false,
  },
  {
    name: "문장부호가 붙은 숫자 (끝의 쉼표·마침표)",
    original: { title: "", excerpt: "It happened in 2026, and again in 2027." },
    translated: { titleKo: "사건", summaryKo: "2026년과 2027년에 발생했다." },
    flagged: false,
  },
];

let failures = 0;
for (const c of cases) {
  try {
    const result = checkNumbers(c.original, c.translated);
    assert.equal(result.flagged, c.flagged, `flagged: 기대 ${c.flagged}, 실제 ${result.flagged} (missing=${JSON.stringify(result.missing)})`);
    if (c.missing) assert.deepEqual(result.missing, c.missing);
    console.log(`PASS  ${c.name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${c.name}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

// 추출 규칙 자체 확인
try {
  assert.deepEqual(extractNumberTokens("It cost $320 million, up 15%."), ["$320 million", "15%"]);
  assert.deepEqual(extractNumberTokens("5 more apps"), ["5"]); // 'm'은 단위가 아니다
  console.log("PASS  토큰 추출");
} catch (error) {
  failures += 1;
  console.log(`FAIL  토큰 추출\n      ${error instanceof Error ? error.message : String(error)}`);
}

console.log(failures === 0 ? "\n모두 통과" : `\n실패 ${failures}건`);
process.exit(failures === 0 ? 0 : 1);
