// 숫자 검증 (PRD R1/R2): 원문(제목+발췌)에 있는 숫자 토큰이 한국어 제목+요약에 "원문 표기 그대로" 있는지 비교한다.
// 환산·반올림·단위 변경(예: $320 million → 3억 2천만 달러)은 일치로 보지 않는다. 일치하지 않으면 사람이 확인하도록 표시한다.

// 숫자 토큰: [통화기호] 숫자(천단위 구분자·소수점 포함) [%, percent, million 등 단위]
// 단위 약어(m, k, b)는 뒤에 글자가 이어지면 단위로 보지 않는다(예: "5 more"의 m).
const NUMBER_TOKEN =
  /(?:[$€£¥₩]\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent\b|(?:thousand|million|billion|trillion|mn|bn|tn)\b|[mkbMKB]\b))?/gi;

export function extractNumberTokens(text: string): string[] {
  const tokens = new Set<string>();
  for (const match of text.matchAll(NUMBER_TOKEN)) {
    // 끝에 붙은 쉼표·마침표는 문장부호이므로 뗀다 (예: "in 2026," → "2026").
    const token = match[0].replace(/[,.]+$/, "").trim();
    if (token) tokens.add(token);
  }
  return [...tokens];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 토큰이 다른 숫자의 일부가 아닐 때만 일치로 본다. (예: 토큰 "3"은 "2026"이나 "3.5" 안에서는 찾지 않는다.)
function containsToken(haystack: string, token: string): boolean {
  const body = escapeRegExp(token).replace(/\s+/g, "\\s+");
  const pattern = new RegExp(`(?<![\\d.,])${body}(?![\\d]|[.,]\\d)`, "i");
  return pattern.test(haystack);
}

export type NumberCheck = {
  // true = 원문 숫자 중 번역·요약에 그대로 없는 것이 있다 → "숫자 확인 필요"
  flagged: boolean;
  // 번역·요약에서 찾지 못한 원문 숫자 토큰
  missing: string[];
};

export function checkNumbers(
  original: { title: string; excerpt: string },
  translated: { titleKo: string; summaryKo: string },
): NumberCheck {
  const sourceTokens = extractNumberTokens(`${original.title}\n${original.excerpt}`);
  const target = `${translated.titleKo}\n${translated.summaryKo}`;
  const missing = sourceTokens.filter((token) => !containsToken(target, token));
  return { flagged: missing.length > 0, missing };
}
