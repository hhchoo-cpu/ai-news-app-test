import "server-only";
import { eq } from "drizzle-orm";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { articles, categories, notionConnection } from "@/db/schema";
import { db } from "@/lib/db";
import { getTargetDatabaseId } from "./config";
import { withNotionClient } from "./connection";
import {
  createdPageIdFromResult,
  findSchemaProblems,
  NotionTargetError,
  pageIdsFromQueryResult,
  parseDatabaseFetch,
  toNotionProperties,
  toolResultText,
} from "./mapping";
import { NotionNotConnectedError } from "./oauth-provider";

export { NotionTargetError };

export class ArticleNotFoundError extends Error {
  constructor() {
    super("기사를 찾을 수 없습니다.");
    this.name = "ArticleNotFoundError";
  }
}

// 번역·요약이 끝난 기사만 저장한다. 노션 '요약'은 항상 한국어 AI 요약이어야 한다.
export class ArticleNotTranslatedError extends Error {
  constructor() {
    super("번역·요약이 끝난 뉴스만 저장할 수 있습니다.");
    this.name = "ArticleNotTranslatedError";
  }
}

// 노션 도구가 오류를 돌려준 경우. 상세(노션 응답)는 서버 로그에만 남기고 화면에는 고정 문구를 쓴다.
export class NotionToolError extends Error {
  constructor(tool: string, detail: string) {
    super(`노션 도구 ${tool} 실패: ${detail.slice(0, 500)}`);
    this.name = "NotionToolError";
  }
}

const ROW_ID = 1;

async function callNotionTool(client: Client, name: string, args: Record<string, unknown>): Promise<string> {
  const result = await client.callTool({ name, arguments: args });
  const text = toolResultText(result.content);
  if (result.isError) throw new NotionToolError(name, text);
  return text;
}

// 저장 대상 data source ID. 처음 한 번 데이터베이스를 읽어 속성을 검사하고 notion_connection에 기록한다.
// 이미 기록돼 있으면 노션을 다시 읽지 않는다(대상을 바꾸려면 연결을 해제하고 다시 연결한다).
export async function ensureTargetDataSource(client: Client): Promise<string> {
  const [row] = await db
    .select({ databaseId: notionConnection.databaseId, dataSourceId: notionConnection.dataSourceId })
    .from(notionConnection)
    .where(eq(notionConnection.id, ROW_ID));
  if (!row) throw new NotionNotConnectedError();
  if (row.dataSourceId) return row.dataSourceId;

  const databaseId = row.databaseId ?? getTargetDatabaseId();
  if (!databaseId) {
    throw new NotionTargetError("저장할 노션 데이터베이스가 지정되지 않았습니다(NOTION_DATABASE_ID).");
  }

  const info = parseDatabaseFetch(await callNotionTool(client, "notion-fetch", { id: databaseId }));
  const problems = findSchemaProblems(info.schema);
  if (problems.length > 0) {
    throw new NotionTargetError(`저장할 노션 데이터베이스의 속성이 맞지 않습니다. ${problems.join(" ")}`);
  }

  await db
    .update(notionConnection)
    .set({
      databaseId,
      dataSourceId: info.dataSourceId,
      databaseTitle: info.title,
      updatedAt: new Date(),
    })
    .where(eq(notionConnection.id, ROW_ID));
  return info.dataSourceId;
}

// 연결 직후(콜백)에 대상 데이터베이스를 미리 확인한다. 실패해도 연결 자체는 유지된다.
export async function verifyTargetDatabase(): Promise<void> {
  await withNotionClient((client) => ensureTargetDataSource(client));
}

// 같은 원문 URL로 이미 만든 행. 앱 DB 기록에 실패했던 저장을 다시 시도할 때 중복 행을 만들지 않게 한다.
async function findPagesByArticleUrl(client: Client, dataSourceId: string, url: string): Promise<string[]> {
  const raw = await callNotionTool(client, "notion-query-data-sources", {
    data: {
      mode: "rows",
      data_source_url: `collection://${dataSourceId}`,
      filter: {
        type: "group",
        operator: "and",
        filters: [
          {
            type: "property",
            property: "원문 URL",
            propertyType: "url",
            operator: "string_is",
            value: { type: "exact", value: url },
          },
        ],
      },
      filter_properties: ["원문 URL"],
      limit: 5,
    },
  });
  return pageIdsFromQueryResult(raw);
}

export type SaveArticleResult = {
  // saved: 이번에 노션 행을 만들었다. already_saved: 이미 저장돼 있었다(앱 기록 또는 노션에 같은 원문 URL 행).
  status: "saved" | "already_saved";
  notionPageId: string;
};

// 기사 1건을 노션 데이터베이스에 1행으로 저장한다(PRD F8). 같은 기사는 몇 번을 눌러도 행이 하나다.
// 중복 방지: 기사 행을 FOR UPDATE로 잠근 채 ① 앱 기록(notion_page_id) ② 노션의 같은 원문 URL 행을 확인한 뒤에만 만든다.
// 동시에 두 번 눌러도 두 번째 요청은 잠금을 기다렸다가 ①에서 끝난다.
export async function saveArticleToNotion(articleId: number): Promise<SaveArticleResult> {
  return db.transaction(async (tx) => {
    const [article] = await tx
      .select({
        titleKo: articles.titleKo,
        summaryKo: articles.summaryKo,
        translationStatus: articles.translationStatus,
        originalTitle: articles.originalTitle,
        url: articles.url,
        source: articles.source,
        publishedAt: articles.publishedAt,
        numberCheckFlag: articles.numberCheckFlag,
        notionPageId: articles.notionPageId,
        categoryName: categories.name,
      })
      .from(articles)
      .innerJoin(categories, eq(articles.categoryId, categories.id))
      .where(eq(articles.id, articleId))
      .for("update", { of: articles });

    if (!article) throw new ArticleNotFoundError();
    if (article.notionPageId) return { status: "already_saved", notionPageId: article.notionPageId };
    if (article.titleKo === null || article.translationStatus !== "done") throw new ArticleNotTranslatedError();
    const titleKo = article.titleKo;

    const outcome = await withNotionClient(async (client) => {
      const dataSourceId = await ensureTargetDataSource(client);

      const existing = await findPagesByArticleUrl(client, dataSourceId, article.url);
      if (existing.length > 0) {
        if (existing.length > 1) {
          console.warn(`[notion/save] 같은 원문 URL 행이 노션에 ${existing.length}개 있습니다. 첫 행을 연결합니다. article=${articleId}`);
        }
        return { status: "already_saved" as const, notionPageId: existing[0] };
      }

      const created = await callNotionTool(client, "notion-create-pages", {
        parent: { type: "data_source_id", data_source_id: dataSourceId },
        pages: [{ properties: toNotionProperties({ ...article, titleKo }) }],
        // 만든 페이지 ID를 바로 기록해야 하므로 동기 실행을 요청한다.
        allow_async: false,
      });

      const pageId =
        createdPageIdFromResult(created) ??
        (await findPagesByArticleUrl(client, dataSourceId, article.url))[0] ??
        null;
      if (!pageId) {
        // 행은 만들어졌을 수 있다. 다시 시도하면 원문 URL 조회로 그 행을 찾아 연결하므로 중복되지 않는다.
        throw new NotionToolError("notion-create-pages", `만든 페이지 ID를 확인하지 못했습니다: ${created.slice(0, 200)}`);
      }
      return { status: "saved" as const, notionPageId: pageId };
    });

    await tx
      .update(articles)
      .set({ notionPageId: outcome.notionPageId, notionSavedAt: new Date() })
      .where(eq(articles.id, articleId));
    return outcome;
  });
}
