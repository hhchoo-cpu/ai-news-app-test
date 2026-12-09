import { redirect } from "next/navigation";

// 메인 화면은 대시보드다. 로그인 검사는 proxy.ts와 /dashboard에서 한다.
export default function Home() {
  redirect("/dashboard");
}
