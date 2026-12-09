// 노션 MCP 도구에 넘길 값 만들기와 도구 결과 해석. 네트워크·DB를 쓰지 않는 순수 함수만 둔다
// (scripts/test-notion-mapping.ts로 검증한다).
import { formatDate } from "@/lib/format-date";

// 저장 대상 데이터베이스가 가져야 하는 속성과 형식(PRD F8). 데이터베이스 속성을 바꾸면 여기와 toNotionProperties를 같이 고친다.
export const REQUIRED_PROPERTIES: Readonly<Record<string, string>> = {
  제목: "title",
  요약: "text",
  카테고리: "text",
  "원문 제목": "text",
  "원문 URL": "url",
  출처: "select",
  발행일: "date",
  "AI 번역·요약": "checkbox",
  "숫자 확인 필요": "checkbox",
};

export type ArticleForNotion = {
  titleKo: string;
  summaryKo: string;
  categoryName: string;
  originalTitle: string;
  url: string;
  source: string;
  publishedAt: Date | null;
  numberCheckFlag: boolean;
};

// 기사 1건 → notion-create-pages의 properties.
// 숫자 정확성: 제목·요약·원문 제목은 DB에 저장된 문자열을 그대로 넘긴다. 다듬거나 자르지 않는다.
// 발행일은 카드와 같은 한국 시간 날짜(YYYY-MM-DD)이며, 발행일이 없으면 없는 날짜를 만들지 않고 비워 둔다.
export function toNotionProperties(article: ArticleForNotion): Record<string, string | number> {
  const properties: Record<string, string | number> = {
    제목: article.titleKo,
    요약: article.summaryKo,
    카테고리: article.categoryName,
    "원문 제목": article.originalTitle,
    "원문 URL": article.url,
    출처: article.source,
    // 번역된 기사만 저장하므로 항상 체크한다(PRD R3).
    "AI 번역·요약": "__YES__",
    "숫자 확인 필요": article.numberCheckFlag ? "__YES__" : "__NO__",
  };
  if (article.publishedAt) {
    properties["date:발행일:start"] = formatDate(article.publishedAt);
    properties["date:발행일:is_datetime"] = 0;
  }
  return properties;
}

// MCP 도구 결과의 text 항목을 이어 붙인다.
export function toolResultText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .filter(
      (item): item is { type: "text"; text: string } =>
        typeof item === "object" &&
        item !== null &&
        item.type === "text" &&
        typeof item.text === "string",
    )
    .map((item) => item.text)
    .join("\n");
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

// 노션 ID를 소문자·하이픈 포함 형식(8-4-4-4-12)으로 맞춘다. ID가 아니면 null.
export function normalizeNotionId(value: string): string | null {
  const trimmed = value.trim();
  if (!UUID.test(trimmed)) return null;
  const hex = trimmed.replaceAll("-", "").toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// 노션 페이지 주소(https://app.notion.com/p/<32hex>, https://www.notion.so/제목-<32hex> 등)에서 페이지 ID를 꺼낸다.
export function pageIdFromUrl(url: string): string | null {
  const match = /^https:\/\/[a-z0-9.-]*notion\.(?:so|com|site)\/(?:[^?#\s]*[/-])?([0-9a-f]{32})(?:[?#]|$)/i.exec(
    url.trim(),
  );
  return match ? normalizeNotionId(match[1]) : null;
}

export type DataSourceInfo = {
  dataSourceId: string;
  title: string | null;
  // 속성 이름 → 형식(title, text, url, select, date, checkbox …)
  schema: Record<string, string>;
};

export class NotionTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotionTargetError";
  }
}

// notion-fetch(데이터베이스) 결과에서 data source ID·제목·속성 형식을 꺼낸다.
// 결과는 {"metadata":…,"title":…,"text":"<database …>"} JSON이고, text 안에 <data-source-state>{JSON}</data-source-state>가 있다.
export function parseDatabaseFetch(raw: string): DataSourceInfo {
  const parsed = tryParseJson(raw);
  const outer = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
  const text = typeof outer?.text === "string" ? outer.text : raw;

  if (outer?.metadata && typeof outer.metadata === "object" && "type" in outer.metadata) {
    const type = (outer.metadata as { type: unknown }).type;
    if (type !== "database") {
      throw new NotionTargetError(`NOTION_DATABASE_ID가 데이터베이스가 아닙니다(형식: ${String(type)}).`);
    }
  }

  const ids = new Set(
    [...text.matchAll(/collection:\/\/([0-9a-f-]{32,36})/gi)]
      .map((m) => normalizeNotionId(m[1]))
      .filter((id): id is string => id !== null),
  );
  if (ids.size === 0) throw new NotionTargetError("데이터베이스의 data source를 찾지 못했습니다.");
  if (ids.size > 1) {
    throw new NotionTargetError("data source가 여러 개인 데이터베이스는 지원하지 않습니다. 하나만 있는 데이터베이스를 지정해 주세요.");
  }
  const [dataSourceId] = ids;

  const stateMatch = /<data-source-state>\s*([\s\S]*?)\s*<\/data-source-state>/.exec(text);
  const state = stateMatch ? tryParseJson(stateMatch[1]) : undefined;
  const rawSchema =
    typeof state === "object" && state !== null && "schema" in state
      ? (state as { schema: unknown }).schema
      : undefined;
  if (typeof rawSchema !== "object" || rawSchema === null) {
    throw new NotionTargetError("데이터베이스 속성 정보를 읽지 못했습니다.");
  }
  const schema: Record<string, string> = {};
  for (const [name, def] of Object.entries(rawSchema as Record<string, unknown>)) {
    if (typeof def === "object" && def !== null && "type" in def && typeof def.type === "string") {
      schema[name] = def.type;
    }
  }

  const stateName =
    typeof state === "object" && state !== null && "name" in state && typeof state.name === "string"
      ? state.name
      : null;
  const title = typeof outer?.title === "string" ? outer.title : stateName;

  return { dataSourceId, title, schema };
}

// 필요한 속성이 없거나 형식이 다르면 문제 목록을 돌려준다. 빈 배열이면 저장할 수 있다.
export function findSchemaProblems(schema: Record<string, string>): string[] {
  const problems: string[] = [];
  for (const [name, type] of Object.entries(REQUIRED_PROPERTIES)) {
    const actual = schema[name];
    if (actual === undefined) problems.push(`'${name}' 속성이 없습니다(${type} 형식 필요).`);
    else if (actual !== type) problems.push(`'${name}' 속성 형식이 ${actual}입니다(${type} 형식 필요).`);
  }
  return problems;
}

// notion-query-data-sources(rows) 결과의 행 페이지 ID 목록. 결과: {"results":[{"url":"https://…/<32hex>", …}], "has_more":…}
export function pageIdsFromQueryResult(raw: string): string[] {
  const parsed = tryParseJson(raw);
  if (typeof parsed !== "object" || parsed === null || !("results" in parsed) || !Array.isArray(parsed.results)) {
    throw new Error("노션 조회 결과 형식을 해석하지 못했습니다.");
  }
  const ids: string[] = [];
  for (const row of parsed.results as unknown[]) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    const id =
      (typeof r.id === "string" ? normalizeNotionId(r.id) : null) ??
      (typeof r.url === "string" ? pageIdFromUrl(r.url) : null);
    if (id) ids.push(id);
  }
  return ids;
}

// notion-create-pages 결과에서 만든 페이지 ID를 꺼낸다. 형식을 확신할 수 없으면 null을 돌려주고,
// 호출자는 원문 URL로 다시 조회해 확인한다(엉뚱한 ID를 저장하지 않는다).
export function createdPageIdFromResult(raw: string): string | null {
  const parsed = tryParseJson(raw);
  if (typeof parsed !== "object" || parsed === null || !("pages" in parsed) || !Array.isArray(parsed.pages)) {
    return null;
  }
  if (parsed.pages.length !== 1) return null;
  const page = parsed.pages[0] as Record<string, unknown> | null;
  if (typeof page !== "object" || page === null) return null;
  return (
    (typeof page.id === "string" ? normalizeNotionId(page.id) : null) ??
    (typeof page.url === "string" ? pageIdFromUrl(page.url) : null)
  );
}
