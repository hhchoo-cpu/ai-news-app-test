import { auth } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// DB 연결 상태 확인용. proxy.ts 외에 라우트에서도 로그인을 서버에서 다시 검사한다(PRD 7장).
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await db.execute(sql`select 1 as ok`);
    return NextResponse.json({ ok: result.rows[0]?.ok === 1 });
  } catch {
    // 오류 상세(연결 정보 포함 가능)는 응답에 싣지 않는다.
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
