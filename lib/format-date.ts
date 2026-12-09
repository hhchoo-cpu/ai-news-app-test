// 발행일은 YYYY-MM-DD로 표시한다(ui.md 4장). 서버 시간대와 무관하게 한국 시간 기준으로 맞춘다.
// 카드와 노션 저장이 같은 함수를 써야 카드에 보이는 날짜와 노션의 발행일이 어긋나지 않는다.
const dateFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}
