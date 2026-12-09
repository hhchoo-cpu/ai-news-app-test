// 예제 데이터 저장: `npm run db:seed-sample`
// 카테고리 → 기사 순서의 단일 트랜잭션이다. name·url 충돌은 건너뛰므로 다시 실행해도 중복이 생기지 않는다.
// 가상 데이터이므로 production 연결에서 실행하면 production에 들어간다(DATABASE_URL 기준).
import { inArray } from "drizzle-orm";
import { db, pool } from "@/lib/db";
import { articles, categories } from "@/db/schema";
import { sampleArticles, sampleCategories } from "@/db/sample-data";

async function main() {
  const result = await db.transaction(async (tx) => {
    const insertedCategories = await tx
      .insert(categories)
      .values(sampleCategories)
      .onConflictDoNothing({ target: categories.name })
      .returning({ id: categories.id });

    const rows = await tx
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(inArray(categories.name, sampleCategories.map((c) => c.name)));
    const idByName = new Map(rows.map((r) => [r.name, r.id]));

    const values = sampleArticles.map(({ categoryName, ...rest }) => {
      const categoryId = idByName.get(categoryName);
      if (categoryId === undefined) throw new Error(`카테고리를 찾을 수 없음: ${categoryName}`);
      return { ...rest, categoryId };
    });

    const insertedArticles = await tx
      .insert(articles)
      .values(values)
      .onConflictDoNothing({ target: articles.url })
      .returning({ id: articles.id });

    return { categories: insertedCategories.length, articles: insertedArticles.length };
  });

  console.log("새로 저장:", result);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
