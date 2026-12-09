import { auth as clerkAuth } from "@clerk/nextjs/server";
import { auth as mcpAuth } from "@modelcontextprotocol/sdk/client/auth.js";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { NOTION_MCP_URL } from "@/lib/notion/config";
import { getConnectionStatus } from "@/lib/notion/connection";
import { DbOAuthProvider } from "@/lib/notion/oauth-provider";
import { isSameOrigin } from "@/lib/same-origin";

// 노션 연결 시작(설정 화면의 form POST). 노션 승인 화면으로 303 리다이렉트한다.
// 동적 클라이언트 등록·PKCE verifier·state는 DbOAuthProvider가 암호화해 notion_connection에 둔다.
export async function POST(request: Request) {
  const { userId } = await clerkAuth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "허용되지 않은 요청입니다." }, { status: 403 });
  }

  const settingsUrl = new URL("/settings/notion", request.url);

  // 이미 연결돼 있으면 새 승인을 시작하지 않는다(팀 공용 연결 1개). 바꾸려면 먼저 연결을 해제한다.
  const status = await getConnectionStatus();
  if (status.state === "connected") {
    return NextResponse.redirect(settingsUrl, 303);
  }

  try {
    const provider = new DbOAuthProvider(db, { interactive: true, userId });
    const result = await mcpAuth(provider, { serverUrl: NOTION_MCP_URL });
    if (result === "AUTHORIZED") {
      settingsUrl.searchParams.set("connected", "1");
      return NextResponse.redirect(settingsUrl, 303);
    }
    if (!provider.authorizationUrl) throw new Error("노션 승인 주소를 받지 못했습니다.");
    return NextResponse.redirect(provider.authorizationUrl, 303);
  } catch (error) {
    console.error("[api/notion/connect] 실패", error);
    settingsUrl.searchParams.set("error", "connect_failed");
    return NextResponse.redirect(settingsUrl, 303);
  }
}
