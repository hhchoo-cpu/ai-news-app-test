import "server-only";

// 노션 MCP 서버 주소. OAuth 메타데이터 탐색(RFC 9728)도 이 주소에서 시작한다.
export const NOTION_MCP_URL = "https://mcp.notion.com/mcp";

// 승인 시작 후 콜백까지 허용하는 시간. 지나면 승인 시도를 무효로 본다.
export const PENDING_AUTH_TTL_MS = 10 * 60 * 1000;

// 만료까지 이 시간 이하로 남으면 사용 전에 미리 갱신한다.
export const REFRESH_MARGIN_MS = 5 * 60 * 1000;

// 앱의 공개 주소(끝의 / 없이). 로컬은 http://localhost:3000, Vercel 배포 후에는 배포 도메인.
// OAuth 콜백 주소가 환경마다 달라서, 환경이 바뀌면 노션 연결을 다시 해야 한다.
export function getAppUrl(): string {
  const raw = process.env.APP_URL;
  if (!raw) throw new Error("APP_URL이 설정되지 않았습니다. 예: http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

export function getNotionRedirectUrl(): string {
  return `${getAppUrl()}/api/notion/callback`;
}

// 뉴스를 저장할 노션 데이터베이스 ID. 연결 후 처음 한 번 확인해 notion_connection에 data source ID와 함께 저장한다.
// 값을 바꾸려면 환경변수를 고친 뒤 노션 연결을 해제하고 다시 연결한다.
export function getTargetDatabaseId(): string | null {
  const raw = process.env.NOTION_DATABASE_ID?.trim();
  return raw ? raw : null;
}