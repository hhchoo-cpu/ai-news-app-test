import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { validateCategoryInput } from "@/lib/category-rules";
import { createCategory } from "@/lib/categories";

// 카테고리 추가. proxy.ts 외에 여기서도 로그인을 서버에서 다시 검사한다(PRD 7장).
// 입력 검증도 서버에서 다시 한다. 화면의 검증은 편의일 뿐 신뢰하지 않는다.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }

  const input = validateCategoryInput({
    name: "name" in body ? body.name : undefined,
    description: "description" in body ? body.description : undefined,
  });
  if (!input.ok) {
    return NextResponse.json({ error: input.message, field: input.field }, { status: 400 });
  }

  try {
    const result = await createCategory({ name: input.name, description: input.description });
    if (!result.ok) {
      return NextResponse.json(
        { error: "이미 있는 카테고리 이름입니다.", field: "name" },
        { status: 409 },
      );
    }
    return NextResponse.json({ category: result.category }, { status: 201 });
  } catch (error) {
    // DB 오류 상세(연결 정보 포함 가능)는 응답에 싣지 않고 서버 로그에만 남긴다.
    console.error("[api/categories] 추가 실패", error);
    return NextResponse.json({ error: "카테고리를 추가하지 못했습니다." }, { status: 500 });
  }
}
