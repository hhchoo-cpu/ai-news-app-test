// 노션 토큰 갱신(행 잠금) 검증. 개발용 1회성 스크립트다.
// 프로토타입(scripts/notion-oauth-prototype.ts)으로 받은 연결을 notion_connection에 임시로 넣고,
// 만료 직전 상태에서 요청 5개가 동시에 갱신을 시도해도 연결이 유지되는지 확인한 뒤 행을 지운다.
//
// 실행: PROTO_STORE=<토큰 JSON 경로> npx tsx --conditions=react-server --env-file=.env.local scripts/test-notion-refresh.ts
// 주의: 갱신하면 노션이 refresh token을 바꾸므로, 실행 후 PROTO_STORE 파일의 토큰은 쓸 수 없게 된다.
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { notionConnection } from "@/db/schema";
import { db, pool } from "@/lib/db";
import { ensureFreshTokens, getConnectionStatus, withNotionClient } from "@/lib/notion/connection";
import { DbOAuthProvider, NotionReauthRequiredError } from "@/lib/notion/oauth-provider";

const store = process.env.PROTO_STORE;
if (!store) throw new Error("PROTO_STORE(프로토타입 토큰 JSON 경로)를 지정하세요.");

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

// 거부 시나리오: 임의의 무효 refresh token으로 갱신을 요구한다.
// 노션이 거부하면 연결은 reauth_required가 되어야 하고 토큰은 지워져야 한다(일시 오류와 구분).
async function rejectedScenario() {
  const [existing] = await db.select({ id: notionConnection.id }).from(notionConnection);
  if (existing) throw new Error("notion_connection에 이미 행이 있습니다. 실제 연결을 지우지 않도록 중단합니다.");

  const saved = JSON.parse(readFileSync(store!, "utf8"));
  const seed = new DbOAuthProvider(db, { interactive: true, userId: "test-seed" });
  await seed.saveClientInformation(saved.client);
  await seed.saveTokens({ ...saved.tokens, access_token: "invalid-access", refresh_token: "invalid-refresh-token" });
  try {
    await db.update(notionConnection).set({ tokenExpiresAt: new Date(Date.now() + 60_000) }).where(eq(notionConnection.id, 1));
    let thrown: unknown = null;
    try {
      await ensureFreshTokens();
    } catch (e) {
      thrown = e;
    }
    check(
      "거부되면 NotionReauthRequiredError",
      thrown instanceof NotionReauthRequiredError,
      thrown ? `(${(thrown as Error).name}: ${(thrown as Error).message})` : "(오류 없음)",
    );
    const status = await getConnectionStatus();
    check("상태가 reauth_required", status.state === "reauth_required", `(${status.state})`);
    const [row] = await db.select().from(notionConnection).where(eq(notionConnection.id, 1));
    check("토큰이 지워짐", row?.tokensEnc === null);
    check("클라이언트 등록은 유지(재승인에 재사용)", !!row?.clientInfoEnc);
  } finally {
    await db.delete(notionConnection).where(eq(notionConnection.id, 1));
    await pool.end();
  }
  console.log(failed === 0 ? "\n모두 통과" : `\n${failed}건 실패`);
  process.exit(failed === 0 ? 0 : 1);
}

// 일시 장애 시나리오: 토큰 엔드포인트가 5xx를 돌려주면 토큰을 지우지 않고(재연결 강요 금지) 일반 오류로 실패해야 한다.
async function transientScenario() {
  const [existing] = await db.select({ id: notionConnection.id }).from(notionConnection);
  if (existing) throw new Error("notion_connection에 이미 행이 있습니다. 실제 연결을 지우지 않도록 중단합니다.");

  const saved = JSON.parse(readFileSync(store!, "utf8"));
  const seed = new DbOAuthProvider(db, { interactive: true, userId: "test-seed" });
  await seed.saveClientInformation(saved.client);
  await seed.saveTokens(saved.tokens);
  const realFetch = globalThis.fetch;
  try {
    await db.update(notionConnection).set({ tokenExpiresAt: new Date(Date.now() + 60_000) }).where(eq(notionConnection.id, 1));
    const [before] = await db.select().from(notionConnection).where(eq(notionConnection.id, 1));

    // 토큰 엔드포인트(/token)만 500으로 바꾼다. 탐색 요청은 실제 노션으로 보낸다.
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (new URL(url).pathname.endsWith("/token")) {
        return new Response(JSON.stringify({ error: "server_error" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    let thrown: unknown = null;
    try {
      await ensureFreshTokens();
    } catch (e) {
      thrown = e;
    }
    globalThis.fetch = realFetch;
    check("일시 장애는 실패로 알린다", thrown instanceof Error, thrown ? `(${(thrown as Error).message})` : "(오류 없음)");
    check("재연결 요구(NotionReauthRequiredError)로 오인하지 않는다", !(thrown instanceof NotionReauthRequiredError));
    const [row] = await db.select().from(notionConnection).where(eq(notionConnection.id, 1));
    check("토큰이 그대로 남아 있다", row?.tokensEnc === before?.tokensEnc && row?.tokensEnc !== null);
    check("상태가 connected 유지", (await getConnectionStatus()).state === "connected");
  } finally {
    globalThis.fetch = realFetch;
    await db.delete(notionConnection).where(eq(notionConnection.id, 1));
    await pool.end();
  }
  console.log(failed === 0 ? "\n모두 통과" : `\n${failed}건 실패`);
  process.exit(failed === 0 ? 0 : 1);
}

async function main() {
  if (process.argv[2] === "rejected") return rejectedScenario();
  if (process.argv[2] === "transient") return transientScenario();
  const [existing] = await db.select({ id: notionConnection.id }).from(notionConnection);
  if (existing) throw new Error("notion_connection에 이미 행이 있습니다. 실제 연결을 지우지 않도록 중단합니다.");

  const saved = JSON.parse(readFileSync(store!, "utf8"));
  const seed = new DbOAuthProvider(db, { interactive: true, userId: "test-seed" });
  await seed.saveClientInformation(saved.client);
  await seed.saveTokens(saved.tokens);

  try {
    check("저장 후 상태가 connected", (await getConnectionStatus()).state === "connected");

    // 만료 1분 전으로 만든다(REFRESH_MARGIN 5분 이내 → 갱신 대상).
    const nearExpiry = new Date(Date.now() + 60_000);
    await db.update(notionConnection).set({ tokenExpiresAt: nearExpiry }).where(eq(notionConnection.id, 1));

    const results = await Promise.allSettled(Array.from({ length: 5 }, () => ensureFreshTokens()));
    const rejected = results.filter((r) => r.status === "rejected");
    check("동시 5건이 모두 성공", rejected.length === 0, rejected.map((r) => String((r as PromiseRejectedResult).reason)).join(" | "));

    const [after] = await db.select().from(notionConnection).where(eq(notionConnection.id, 1));
    const hoursLeft = after?.tokenExpiresAt ? (after.tokenExpiresAt.getTime() - Date.now()) / 3_600_000 : 0;
    check("갱신되어 만료가 약 8시간 뒤로 늘어남", hoursLeft > 7.5 && hoursLeft <= 8, `(${hoursLeft.toFixed(2)}시간)`);
    check("갱신 후에도 상태가 connected", (await getConnectionStatus()).state === "connected");

    // 갱신된 토큰으로 실제 MCP 호출이 되는지 확인한다.
    const who = await withNotionClient((client) => client.callTool({ name: "notion-get-self", arguments: {} }));
    const text = JSON.stringify(who.content);
    check("갱신된 토큰으로 노션 호출 성공", text.includes("workspace"));

    // 갱신이 필요 없는 상태에서는 토큰을 건드리지 않아야 한다(불필요한 refresh token 교체 방지).
    const before2 = after?.tokensEnc;
    await ensureFreshTokens();
    const [after2] = await db.select().from(notionConnection).where(eq(notionConnection.id, 1));
    check("만료가 멀면 갱신하지 않는다", after2?.tokensEnc === before2);
  } finally {
    await db.delete(notionConnection).where(eq(notionConnection.id, 1));
    const [left] = await db.select({ id: notionConnection.id }).from(notionConnection);
    console.log(left ? "경고: 임시 행이 남아 있음" : "임시 행 삭제 완료");
    await pool.end();
  }
  console.log(failed === 0 ? "\n모두 통과" : `\n${failed}건 실패`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("[실패]", e instanceof Error ? `${e.name}: ${e.message}` : e);
  process.exit(1);
});
