import { attachDatabasePool } from "@vercel/functions";
import { parseEnv } from "@neon/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import config from "@/neon";

// 앱 트래픽은 pooled 연결(DATABASE_URL)을 쓴다. 마이그레이션은 DATABASE_URL_UNPOOLED(direct)를 쓴다.
// 비밀값이므로 서버 코드에서만 import 한다(클라이언트 컴포넌트에서 import 금지).
const { postgres } = parseEnv(config, ["DATABASE_URL"]);

// dev 핫 리로드 때 풀이 계속 늘어나지 않도록 globalThis에 한 번만 만든다.
const globalForDb = globalThis as unknown as { __pgPool?: Pool };

function createPool(): Pool {
  const pool = new Pool({ connectionString: postgres.databaseUrl });
  // Vercel Fluid compute: 함수가 멈추기 전에 유휴 연결을 정리한다.
  attachDatabasePool(pool);
  return pool;
}

export const pool = (globalForDb.__pgPool ??= createPool());
// casing은 drizzle.config.ts와 반드시 같아야 한다(TS camelCase ↔ DB snake_case).
export const db = drizzle({ client: pool, schema, casing: "snake_case" });
