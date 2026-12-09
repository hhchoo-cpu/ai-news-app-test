import "server-only";
import { sql } from "drizzle-orm";
import { categories } from "@/db/schema";
import { db } from "@/lib/db";

export type CreatedCategory = {
  id: number;
  name: string;
  description: string;
  sortOrder: number;
  isFallback: boolean;
};

export type CreateCategoryResult =
  | { ok: true; category: CreatedCategory }
  | { ok: false; reason: "duplicate" };

// PostgreSQL unique_violation. drizzle은 드라이버 오류를 cause에 담아 던지므로 둘 다 본다.
function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  const causeCode = ((error as { cause?: unknown } | null)?.cause as { code?: unknown } | undefined)?.code;
  return code === "23505" || causeCode === "23505";
}

// 입력은 validateCategoryInput으로 이미 검증·정리된 값이어야 한다.
// - 이름 중복은 대소문자를 무시하고 막는다(PRD F6). 동시에 같은 이름이 들어와도 DB unique 제약이 최종으로 막는다.
// - sortOrder는 현재 최댓값 + 1이다. 목록은 "기타"(isFallback)를 항상 마지막에 두므로 새 칩은 기타 앞에 나타난다.
// - 새 카테고리는 isFallback = false다. "기타"는 하나뿐이며 여기서 만들지 않는다.
export async function createCategory(input: {
  name: string;
  description: string;
}): Promise<CreateCategoryResult> {
  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(sql`lower(${categories.name}) = lower(${input.name})`)
    .limit(1);
  if (existing.length > 0) return { ok: false, reason: "duplicate" };

  try {
    const [row] = await db
      .insert(categories)
      .values({
        name: input.name,
        description: input.description,
        sortOrder: sql`(select coalesce(max(${categories.sortOrder}), 0) + 1 from ${categories})`,
        isFallback: false,
      })
      .returning({
        id: categories.id,
        name: categories.name,
        description: categories.description,
        sortOrder: categories.sortOrder,
        isFallback: categories.isFallback,
      });
    return { ok: true, category: row };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate" };
    throw error;
  }
}
