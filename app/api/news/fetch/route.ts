import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { FallbackCategoryMissingError, ingestAll } from "@/lib/ingest";

// 피드 요청 타임아웃(10초)보다 넉넉하게, 서버리스 시간 제한을 명시한다.
export const maxDuration = 30;

// 뉴스 가져오기: 지난 24시간 RSS를 읽어 articles에 저장한다.
// proxy.ts 외에 여기서도 로그인을 서버에서 다시 검사한다(PRD 7장).
export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await ingestAll();
    // 모든 소스가 실패했을 때만 오류 상태로 알린다. 일부만 실패하면 저장된 결과와 함께 200으로 돌려준다.
    const allFailed = result.failedSources === result.sources.length;
    return NextResponse.json(result, { status: allFailed ? 502 : 200 });
  } catch (error) {
    if (error instanceof FallbackCategoryMissingError) {
      return NextResponse.json(
        { error: '"기타" 카테고리가 등록되어 있지 않아 저장할 수 없습니다.' },
        { status: 409 },
      );
    }
    console.error("[api/news/fetch] 실패", error);
    return NextResponse.json({ error: "뉴스를 가져오지 못했습니다." }, { status: 500 });
  }
}
