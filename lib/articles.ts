import "server-only";
import { and, count, desc, eq, ilike, max, or, type SQL, sql } from "drizzle-orm";
import { io } from "next/cache";
import { articles, categories } from "@/db/schema";
import { db } from "@/lib/db";
import { toContainsPattern } from "@/lib/search-rules";

// 한 페이지에 보여주는 카드 수. 3열 그리드에서 3×3으로 딱 맞는다.
export const PAGE_SIZE = 9;

// 칩 순서: 등록된 카테고리는 sortOrder 순, "기타"(isFallback)는 마지막 (ui.md 3.3)
export async function listCategories() {
  // pg 드라이버가 Date.now()를 읽으므로, prerender가 이 지점을 넘지 않게 요청 시점으로 미룬다.
  await io();
  return db
    .select({
      id: categories.id,
      name: categories.name,
      isFallback: categories.isFallback,
    })
    .from(categories)
    .orderBy(categories.isFallback, categories.sortOrder, categories.id);
}

// 목록 필터. 카테고리와 키워드는 함께 적용한다(AND).
export type ArticleFilter = {
  categoryId?: number;
  // lib/search-rules.ts의 parseSearchQuery로 정리한 단어. 비어 있으면 키워드 검색을 하지 않는다.
  terms?: string[];
};

// 키워드 검색: 단어마다 한국어 제목·한국어 요약·원문 제목 중 하나에 부분 일치(대소문자 무시)해야 하고,
// 모든 단어가 맞아야 한다. 번역 전 기사는 한국어 제목이 NULL이라 요약 칸(RSS 발췌)과 원문 제목에서 찾는다.
// 검색어는 매개변수로 넘기고, LIKE 특수 문자(\ % _)는 이스케이프해 글자 그대로 찾는다.
function buildWhere({ categoryId, terms = [] }: ArticleFilter): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (categoryId !== undefined) conditions.push(eq(articles.categoryId, categoryId));
  for (const term of terms) {
    const pattern = toContainsPattern(term);
    conditions.push(
      or(
        ilike(articles.titleKo, pattern),
        ilike(articles.summaryKo, pattern),
        ilike(articles.originalTitle, pattern),
      ),
    );
  }
  return conditions.length === 0 ? undefined : and(...conditions);
}

// 필터 조건에 맞는 전체 기사 수. 페이지 수 계산에 쓴다.
export async function countArticles(filter: ArticleFilter) {
  await io();
  const [row] = await db.select({ total: count() }).from(articles).where(buildWhere(filter));
  return row.total;
}

// 최신순: 발행일 내림차순. 발행일이 없는(NULL) 기사는 맨 뒤로 보내고 수집일 순으로 정렬한다.
// 필터는 서버 쿼리로 처리한다 (PRD F5). page는 1부터 시작하고 PAGE_SIZE건씩 끊어 보여준다.
// 정렬 키 끝에 id를 둬서 같은 시각의 기사도 페이지 사이에서 순서가 흔들리지 않는다.
export async function listArticles(filter: ArticleFilter, page: number) {
  await io();
  return db
    .select({
      id: articles.id,
      source: articles.source,
      url: articles.url,
      originalTitle: articles.originalTitle,
      titleKo: articles.titleKo,
      summaryKo: articles.summaryKo,
      publishedAt: articles.publishedAt,
      numberCheckFlag: articles.numberCheckFlag,
      translationStatus: articles.translationStatus,
      // 노션 저장 여부("저장됨" 표시). 값이 있으면 이미 저장한 기사다.
      notionPageId: articles.notionPageId,
      categoryId: articles.categoryId,
      categoryName: categories.name,
    })
    .from(articles)
    .innerJoin(categories, eq(articles.categoryId, categories.id))
    .where(buildWhere(filter))
    .orderBy(
      sql`${articles.publishedAt} desc nulls last`,
      desc(articles.fetchedAt),
      desc(articles.id),
    )
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
}

// 히어로 통계: 필터·페이지와 무관하게 DB에 있는 전체 건수와 가장 최근 발행일.
export async function getArticleStats() {
  await io();
  const [row] = await db
    .select({ total: count(), latestPublishedAt: max(articles.publishedAt) })
    .from(articles);
  return { total: row.total, latestPublishedAt: row.latestPublishedAt };
}

export type ArticleListItem = Awaited<ReturnType<typeof listArticles>>[number];
export type CategoryListItem = Awaited<ReturnType<typeof listCategories>>[number];
