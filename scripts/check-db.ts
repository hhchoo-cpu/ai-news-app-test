// DB 연결 end-to-end 확인: `npm run db:check`
// lib/db.ts와 같은 풀·드라이버로 접속해 서버 버전을 읽고, 임시 테이블에 쓰기/읽기 후 롤백한다.
// 임시 테이블 + ROLLBACK이라 production 브랜치에 데이터가 남지 않는다.
import { sql } from "drizzle-orm";
import { db, pool } from "@/lib/db";

async function main() {
  const ping = await db.execute(sql`select 1 as ok, current_database() as db, version() as version`);
  const row = ping.rows[0];
  console.log("ping:", { ok: row.ok, database: row.db, version: String(row.version).split(" ").slice(0, 2).join(" ") });

  const host = new URL(process.env.DATABASE_URL!).hostname;
  console.log("pooled 연결 사용:", host.includes("-pooler"));

  await db.transaction(async (tx) => {
    await tx.execute(sql`create temp table _check (id int primary key, amount numeric(18,4) not null) on commit drop`);
    await tx.execute(sql`insert into _check values (1, 1234567.8912)`);
    const read = await tx.execute(sql`select amount::text as amount from _check where id = 1`);
    console.log("write/read 왕복 (numeric 정확도):", read.rows[0].amount);
    if (read.rows[0].amount !== "1234567.8912") throw new Error("numeric 값이 달라졌다");
    tx.rollback();
  }).catch((e: unknown) => {
    if (!(e instanceof Error && e.message === "Rollback")) throw e;
  });

  const left = await db.execute(sql`select to_regclass('pg_temp._check') as t`);
  console.log("롤백 후 임시 테이블 잔존:", left.rows[0].t !== null);
}

main()
  .then(() => pool.end())
  .catch(async (e) => {
    console.error("FAILED:", e instanceof Error ? e.message : e);
    await pool.end();
    process.exit(1);
  });
