import { defineConfig } from "drizzle-kit";

// drizzle-kit은 .env.local을 자동으로 읽지 않으므로 직접 불러온다.
// (CI 등에서 파일이 없으면 이미 설정된 환경변수를 그대로 쓴다.)
try {
  process.loadEnvFile(".env.local");
} catch {
  // 파일 없음: 무시
}

// 마이그레이션은 pooled(PgBouncer)가 아닌 direct 연결로 실행해야 한다.
// 앱 런타임(lib/db.ts)은 pooled DATABASE_URL을 쓴다.
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  throw new Error("DATABASE_URL_UNPOOLED가 설정되지 않았습니다. .env.local을 확인하세요.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  // lib/db.ts의 casing 설정과 반드시 같아야 한다.
  casing: "snake_case",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
