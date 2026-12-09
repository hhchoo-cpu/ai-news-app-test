import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { disconnectNotion } from "@/lib/notion/connection";
import { isSameOrigin } from "@/lib/same-origin";

// 노션 연결 해제(설정 화면의 form POST). 앱 DB의 연결 정보만 지운다.
// 노션 쪽 권한 취소는 노션 설정에서 한다. 이미 저장한 기사의 "저장됨" 기록은 그대로 둔다.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "허용되지 않은 요청입니다." }, { status: 403 });
  }

  const settingsUrl = new URL("/settings/notion", request.url);
  try {
    await disconnectNotion();
    settingsUrl.searchParams.set("disconnected", "1");
  } catch (error) {
    console.error("[api/notion/disconnect] 실패", error);
    settingsUrl.searchParams.set("error", "disconnect_failed");
  }
  return NextResponse.redirect(settingsUrl, 303);
}
