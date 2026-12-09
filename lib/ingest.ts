import "server-only";
import { eq } from "drizzle-orm";
import { articles, categories, type NewArticle } from "@/db/schema";
import { db } from "@/lib/db";
import { FEEDS, FETCH_WINDOW_HOURS, type Feed } from "@/lib/feeds";
import { FeedError, fetchFeed, type FeedItem } from "@/lib/rss";

export type SourceResult =
  | {
      source: string;
      ok: true;
      // 피드가 돌려준 항목 수
      received: number;
      // 24시간 이내이고 URL이 유효해 저장을 시도한 건수
      candidates: number;
      // 실제로 새로 저장된 건수 (DB가 돌려준 값)
      inserted: number;
      // 이미 DB에 있는 URL이라 건너뛴 건수
      duplicates: number;
      // 발행일이 없어 24시간 이내인지 알 수 없어 건너뛴 건수
      skippedNoDate: number;
    }
  | { source: string; ok: false; error: string };

export type IngestResult = {
  windowHours: number;
  insertedTotal: number;
  duplicatesTotal: number;
  failedSources: number;
  sources: SourceResult[];
};

// "기타" 카테고리가 DB에 없을 때. 임의로 만들지 않고 호출자에게 알린다.
export class FallbackCategoryMissingError extends Error {}

// URL 기준 중복 처리를 위한 정규화: http(s)만 허용하고 #fragment만 제거한다.
// 쿼리 문자열은 서로 다른 글을 가리킬 수 있어 건드리지 않는다.
function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

async function getFallbackCategoryId(): Promise<number> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.isFallback, true))
    .limit(1);
  if (!row) throw new FallbackCategoryMissingError();
  return row.id;
}

async function ingestFeed(feed: Feed, since: Date, categoryId: number): Promise<SourceResult> {
  let items: FeedItem[];
  try {
    items = await fetchFeed(feed);
  } catch (error) {
    return {
      source: feed.source,
      ok: false,
      error: error instanceof FeedError ? error.message : "알 수 없는 오류",
    };
  }

  let skippedNoDate = 0;
  // 같은 URL이 한 번에 두 번 들어와도 한 건으로 센다.
  const byUrl = new Map<string, NewArticle>();

  for (const item of items) {
    if (!item.publishedAt) {
      skippedNoDate += 1;
      continue;
    }
    if (item.publishedAt < since) continue;

    const url = normalizeUrl(item.url);
    if (!url || byUrl.has(url)) continue;

    byUrl.set(url, {
      source: feed.source,
      url,
      originalTitle: item.title,
      originalExcerpt: item.excerpt,
      // 번역·요약·분류는 여기서 하지 않는다. NULL로 두고 요약 자리에는 RSS 발췌문을 임시로 넣는다.
      // translationStatus는 DB 기본값 pending으로 들어가고, /api/news/translate가 Claude로 처리해 덮어쓴다.
      // 이미 있는 URL은 INSERT 단계에서 걸러지므로 중복 기사는 Claude 대상이 되지 않는다.
      titleKo: null,
      summaryKo: item.excerpt,
      publishedAt: item.publishedAt,
      categoryId,
    });
  }

  const rows = [...byUrl.values()];
  if (rows.length === 0) {
    return {
      source: feed.source,
      ok: true,
      received: items.length,
      candidates: 0,
      inserted: 0,
      duplicates: 0,
      skippedNoDate,
    };
  }

  try {
    // 이미 있는 URL은 건너뛰고, 실제로 들어간 행만 돌려받아 신규 건수를 센다.
    const inserted = await db
      .insert(articles)
      .values(rows)
      .onConflictDoNothing({ target: articles.url })
      .returning({ id: articles.id });

    return {
      source: feed.source,
      ok: true,
      received: items.length,
      candidates: rows.length,
      inserted: inserted.length,
      duplicates: rows.length - inserted.length,
      skippedNoDate,
    };
  } catch (error) {
    // DB 오류 상세(연결 정보 포함 가능)는 응답에 싣지 않고 서버 로그에만 남긴다.
    console.error(`[ingest] ${feed.source} 저장 실패`, error);
    return { source: feed.source, ok: false, error: "저장 실패" };
  }
}

// 모든 피드를 병렬로 읽어 저장한다. 한 소스가 실패해도 나머지는 저장한다(부분 실패 허용).
export async function ingestAll(now: Date = new Date()): Promise<IngestResult> {
  const since = new Date(now.getTime() - FETCH_WINDOW_HOURS * 60 * 60 * 1000);
  const categoryId = await getFallbackCategoryId();

  const sources = await Promise.all(FEEDS.map((feed) => ingestFeed(feed, since, categoryId)));

  return {
    windowHours: FETCH_WINDOW_HOURS,
    insertedTotal: sources.reduce((sum, s) => sum + (s.ok ? s.inserted : 0), 0),
    duplicatesTotal: sources.reduce((sum, s) => sum + (s.ok ? s.duplicates : 0), 0),
    failedSources: sources.filter((s) => !s.ok).length,
    sources,
  };
}
