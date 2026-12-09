import "server-only";
import { count, desc, eq, ne, and, sql } from "drizzle-orm";
import { articles, categories } from "@/db/schema";
import { db } from "@/lib/db";
import { getModel } from "@/lib/ai/client";
import { runPool, translateArticle } from "@/lib/ai/process";
import type { CategoryOption } from "@/lib/ai/prompt";
import { FallbackCategoryMissingError } from "@/lib/ingest";

// 한 번의 요청에서 처리하는 기사 수와 동시 호출 수. 서버리스 실행 시간(현재 30초)과 API 한도에 맞춰 조정한다.
export const BATCH_SIZE = 6;
export const CONCURRENCY = 3;

export type TranslateBatchResult = {
  model: string;
  // 이번 요청에서 Claude를 호출한 기사 수 (SDK 내부 자동 재시도는 세지 않는다)
  claudeCalls: number;
  succeeded: number;
  failed: number;
  // 성공했지만 원문 숫자가 요약에 그대로 없어 "숫자 확인 필요"가 된 건수
  numberFlagged: number;
  // 아직 처리 대기(pending)인 전체 기사 수. 0이 될 때까지 다시 호출한다.
  remaining: number;
  // 실패 상태(failed)인 전체 기사 수. 사용자가 다시 시도하면 pending으로 돌아간다.
  failedTotal: number;
};

async function countByStatus(status: "pending" | "failed"): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(articles)
    .where(eq(articles.translationStatus, status));
  return row.total;
}

// pending 기사 최대 BATCH_SIZE건을 번역·요약·분류해 저장한다.
// - pending만 호출하므로 이미 처리된 기사와 중복 URL은 Claude를 호출하지 않는다 (비용 통제).
// - 기사 하나가 끝날 때마다 바로 저장하고, 실패해도 나머지는 계속 처리한다 (부분 실패 허용).
// - retry=true면 먼저 failed를 pending으로 되돌린다. 이 호출을 사용자 동작 1회당 한 번만 보낸다.
//   (이번 요청에서 다시 실패한 기사는 failed로 남고 자동으로 재선택되지 않는다.)
export async function runTranslateBatch(options: { retry: boolean }): Promise<TranslateBatchResult> {
  const categoryRows: CategoryOption[] = await db
    .select({
      id: categories.id,
      name: categories.name,
      description: categories.description,
      isFallback: categories.isFallback,
    })
    .from(categories)
    .orderBy(categories.isFallback, categories.sortOrder, categories.id);

  const fallback = categoryRows.find((c) => c.isFallback);
  if (!fallback) throw new FallbackCategoryMissingError();
  const idByName = new Map(categoryRows.map((c) => [c.name, c.id]));

  if (options.retry) {
    await db
      .update(articles)
      .set({ translationStatus: "pending" })
      .where(eq(articles.translationStatus, "failed"));
  }

  const candidates = await db
    .select({
      id: articles.id,
      originalTitle: articles.originalTitle,
      originalExcerpt: articles.originalExcerpt,
    })
    .from(articles)
    .where(eq(articles.translationStatus, "pending"))
    .orderBy(sql`${articles.publishedAt} desc nulls last`, desc(articles.id))
    .limit(BATCH_SIZE);

  let claudeCalls = 0;
  let succeeded = 0;
  let failed = 0;
  let numberFlagged = 0;

  await runPool(candidates, CONCURRENCY, async (article) => {
    // 설정 오류(AiConfigError)는 여기서 던져져 runPool이 요청 전체를 중단한다.
    const outcome = await translateArticle(article, categoryRows);
    claudeCalls += 1;

    try {
      if (outcome.ok) {
        await db
          .update(articles)
          .set({
            titleKo: outcome.titleKo,
            summaryKo: outcome.summaryKo,
            // 모델이 목록 밖 이름을 돌려줘도(스키마상 불가능하지만 방어) "기타"로 둔다.
            categoryId: idByName.get(outcome.category) ?? fallback.id,
            numberCheckFlag: outcome.numberCheck.flagged,
            translationStatus: "done",
            translationError: null,
          })
          // 다른 요청이 먼저 끝낸 기사는 덮어쓰지 않는다.
          .where(and(eq(articles.id, article.id), ne(articles.translationStatus, "done")));
        succeeded += 1;
        if (outcome.numberCheck.flagged) numberFlagged += 1;
      } else {
        await db
          .update(articles)
          .set({
            translationStatus: "failed",
            translationAttempts: sql`${articles.translationAttempts} + 1`,
            translationError: outcome.reason,
          })
          .where(and(eq(articles.id, article.id), ne(articles.translationStatus, "done")));
        failed += 1;
      }
    } catch (error) {
      // DB 오류 상세(연결 정보 포함 가능)는 서버 로그에만 남긴다. 이 기사는 pending으로 남아 다음에 다시 처리된다.
      console.error(`[translate] 기사 ${article.id} 저장 실패`, error);
      failed += 1;
    }
  });

  return {
    model: getModel(),
    claudeCalls,
    succeeded,
    failed,
    numberFlagged,
    remaining: await countByStatus("pending"),
    failedTotal: await countByStatus("failed"),
  };
}
