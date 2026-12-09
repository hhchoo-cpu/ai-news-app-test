import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { AiConfigError } from "@/lib/ai/client";
import { runTranslateBatch } from "@/lib/ai/translate-batch";
import { FallbackCategoryMissingError } from "@/lib/ingest";

// 6건을 동시 3개씩 두 번에 나눠 처리한다. Claude 호출 한 번이 보통 몇 초라 30초 안에 들어온다.
// 배포 환경의 실제 한도는 PRD 13장 미확정이므로 확정되면 BATCH_SIZE와 함께 다시 본다.
export const maxDuration = 30;

// 번역·요약·분류: 대기(pending) 기사 한 묶음을 Claude로 처리한다.
// 응답의 remaining이 0이 될 때까지 화면이 다시 호출한다. 실패 건 재시도는 { "retry": true }로 첫 호출에만 보낸다.
// proxy.ts 외에 여기서도 로그인을 서버에서 다시 검사한다(PRD 7장).
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 본문은 선택이다. 없거나 잘못되면 retry=false로 본다.
  const body: unknown = await request.json().catch(() => null);
  const retry = typeof body === "object" && body !== null && "retry" in body && body.retry === true;

  try {
    const result = await runTranslateBatch({ retry });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AiConfigError) {
      // 메시지는 우리가 쓴 고정 문구다(키 값은 포함하지 않는다).
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof FallbackCategoryMissingError) {
      return NextResponse.json(
        { error: '"기타" 카테고리가 등록되어 있지 않아 분류할 수 없습니다.' },
        { status: 409 },
      );
    }
    console.error("[api/news/translate] 실패", error);
    return NextResponse.json({ error: "번역·요약을 처리하지 못했습니다." }, { status: 500 });
  }
}
