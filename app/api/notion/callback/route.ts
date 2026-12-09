import { timingSafeEqual } from "node:crypto";
import { auth as clerkAuth } from "@clerk/nextjs/server";
import { auth as mcpAuth } from "@modelcontextprotocol/sdk/client/auth.js";
import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { notionConnection } from "@/db/schema";
import { db } from "@/lib/db";
import { NOTION_MCP_URL } from "@/lib/notion/config";
import { applyInvalidation, DbOAuthProvider } from "@/lib/notion/oauth-provider";
import { NotionTargetError, verifyTargetDatabase } from "@/lib/notion/save";

export const maxDuration = 30;

function sameState(expected: string, actual: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}

// 노션 승인 후 돌아오는 주소. state를 확인한 뒤 code를 토큰으로 바꾸고, 저장 대상 데이터베이스를 미리 확인한다.
// 로그인은 proxy.ts가 먼저 막고, 여기서도 다시 검사한다(PRD 7장).
export async function GET(request: NextRequest) {
  const { userId } = await clerkAuth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settingsUrl = new URL("/settings/notion", request.url);
  const fail = (code: string) => {
    settingsUrl.searchParams.set("error", code);
    return NextResponse.redirect(settingsUrl);
  };

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const oauthError = params.get("error");

  const [row] = await db
    .select({ pendingState: notionConnection.pendingState })
    .from(notionConnection)
    .where(eq(notionConnection.id, 1));

  // 우리가 시작한 승인인지 확인한다(CSRF). 진행 중인 승인이 없거나 state가 다르면 아무것도 바꾸지 않는다.
  if (!row?.pendingState || !state || !sameState(row.pendingState, state)) {
    return fail("state_mismatch");
  }

  if (oauthError || !code) {
    await applyInvalidation(db, "verifier");
    return fail(oauthError === "access_denied" ? "denied" : "authorize_failed");
  }

  try {
    const provider = new DbOAuthProvider(db, { interactive: true, userId });
    const result = await mcpAuth(provider, { serverUrl: NOTION_MCP_URL, authorizationCode: code });
    if (result !== "AUTHORIZED") return fail("authorize_failed");
  } catch (error) {
    console.error("[api/notion/callback] 토큰 교환 실패", error);
    await applyInvalidation(db, "verifier").catch(() => {});
    return fail("authorize_failed");
  }

  settingsUrl.searchParams.set("connected", "1");
  try {
    await verifyTargetDatabase();
  } catch (error) {
    // 연결은 성공했다. 대상 확인만 실패했으므로 설정 화면에 경고로 보여주고, 저장할 때 다시 확인한다.
    console.error("[api/notion/callback] 대상 데이터베이스 확인 실패", error);
    settingsUrl.searchParams.set("target", error instanceof NotionTargetError ? "invalid" : "unchecked");
  }
  return NextResponse.redirect(settingsUrl);
}
