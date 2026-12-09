import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { NotionCryptoError } from "@/lib/notion/crypto";
import { NotionNotConnectedError, NotionReauthRequiredError } from "@/lib/notion/oauth-provider";
import {
  ArticleNotFoundError,
  ArticleNotTranslatedError,
  NotionTargetError,
  saveArticleToNotion,
} from "@/lib/notion/save";
import { isSameOrigin } from "@/lib/same-origin";

// 노션 호출(토큰 확인 → 대상 확인 → 중복 조회 → 행 생성)은 보통 몇 초 안에 끝난다.
export const maxDuration = 30;

// 뉴스 1건을 노션 데이터베이스에 저장한다(PRD F8). 본문: { "articleId": number }
// proxy.ts 외에 여기서도 로그인을 서버에서 다시 검사한다(PRD 7장).
// code는 화면이 "노션 연결 설정" 안내를 붙일지 판단하는 데 쓴다.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "허용되지 않은 요청입니다." }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const articleId =
    typeof body === "object" && body !== null && "articleId" in body ? body.articleId : undefined;
  if (typeof articleId !== "number" || !Number.isSafeInteger(articleId) || articleId < 1) {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }

  try {
    const result = await saveArticleToNotion(articleId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ArticleNotFoundError) {
      return NextResponse.json({ error: error.message, code: "not_found" }, { status: 404 });
    }
    if (error instanceof ArticleNotTranslatedError) {
      return NextResponse.json({ error: error.message, code: "not_translated" }, { status: 409 });
    }
    if (error instanceof NotionNotConnectedError) {
      return NextResponse.json(
        { error: "노션이 연결되어 있지 않습니다.", code: "not_connected" },
        { status: 409 },
      );
    }
    if (error instanceof NotionReauthRequiredError || error instanceof NotionCryptoError) {
      if (error instanceof NotionCryptoError) console.error("[api/notion/save] 연결 정보 복호화 실패", error);
      return NextResponse.json(
        { error: "노션 연결이 만료되었습니다. 다시 연결해 주세요.", code: "reauth_required" },
        { status: 409 },
      );
    }
    if (error instanceof NotionTargetError) {
      // 우리가 만든 고정 문구(속성 이름 포함)다. 노션 응답 원문은 들어 있지 않다.
      console.error("[api/notion/save] 대상 데이터베이스 문제", error.message);
      return NextResponse.json({ error: error.message, code: "target_invalid" }, { status: 409 });
    }
    // 노션 도구 오류·네트워크 오류. 상세는 서버 로그에만 남긴다.
    console.error("[api/notion/save] 실패", error);
    return NextResponse.json(
      { error: "노션에 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", code: "notion_error" },
      { status: 502 },
    );
  }
}
