import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

// proxy.ts에 더해 DB를 읽는 서버 컴포넌트마다 로그인을 다시 검사한다(PRD 7장).
export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?redirect_url=/dashboard");
  return userId;
}
