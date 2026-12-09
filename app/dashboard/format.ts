import { formatDate } from "@/lib/format-date";

// 날짜 형식(한국 시간 YYYY-MM-DD)은 노션 저장과 같이 쓰므로 lib/format-date.ts에 둔다.
export { formatDate };

// 발행일이 없으면 없는 날짜를 만들지 않고 그대로 알린다.
export function formatPublishedAt(date: Date | null): string {
  return date ? formatDate(date) : "발행일 미상";
}
