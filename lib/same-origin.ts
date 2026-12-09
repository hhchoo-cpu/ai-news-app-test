import "server-only";

// 상태를 바꾸는 POST가 우리 화면에서 온 요청인지 확인한다(CSRF 방어 보강).
// 브라우저는 POST에 Origin을 붙인다. Origin이 있으면 요청 주소의 origin과 같아야 한다.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
