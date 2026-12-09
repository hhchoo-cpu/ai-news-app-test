// 노션 MCP 서버 OAuth 프로토타입 (1회성 검증용, 앱 코드가 아니다).
// 확인하려는 것: ① 동적 클라이언트 등록 ② localhost 콜백 ③ 토큰 발급 ④ 리프레시 ⑤ 서버에서 도구 호출
//
// 사용: npx tsx scripts/notion-oauth-prototype.ts <auth|tools|refresh-test|save-test>
// 토큰·클라이언트 정보는 PROTO_STORE 경로의 JSON 파일에만 저장한다(프로젝트 밖). 토큰 값은 출력하지 않는다.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";

const MCP_URL = "https://mcp.notion.com/mcp";
// 개발 서버가 3000을 쓰고 있어도 검증할 수 있도록 프로토타입은 3100을 기본으로 쓴다.
const REDIRECT = process.env.PROTO_REDIRECT ?? "http://localhost:3100/api/notion/callback";
const STORE = process.env.PROTO_STORE;
// 대상 노션 데이터베이스·data source ID는 코드에 두지 않고 환경변수로 받는다(tools/save-test 모드에서만 필요).
const DATA_SOURCE_ID = process.env.PROTO_DATA_SOURCE_ID ?? "";
const DATABASE_ID = process.env.NOTION_DATABASE_ID ?? "";

if (!STORE) throw new Error("PROTO_STORE(토큰 저장 파일 경로)를 지정하세요.");

type Store = {
  client?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  verifier?: string;
  state?: string;
};
const read = (): Store => (existsSync(STORE) ? JSON.parse(readFileSync(STORE, "utf8")) : {});
const write = (patch: Partial<Store>) => writeFileSync(STORE, JSON.stringify({ ...read(), ...patch }, null, 2));

let refreshedCount = 0;

class FileProvider implements OAuthClientProvider {
  get redirectUrl() {
    return REDIRECT;
  }
  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "AI News Collector (prototype)",
      redirect_uris: [REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  state() {
    const s = randomBytes(16).toString("hex");
    write({ state: s });
    return s;
  }
  clientInformation() {
    return read().client;
  }
  saveClientInformation(client: OAuthClientInformationMixed) {
    console.log("[등록] 동적 클라이언트 등록 완료. client_id 길이:", String(client.client_id).length);
    write({ client });
  }
  tokens() {
    return read().tokens;
  }
  saveTokens(tokens: OAuthTokens) {
    refreshedCount++;
    const before = read().tokens;
    console.log("[토큰 저장]", {
      access_token_len: tokens.access_token.length,
      has_refresh_token: !!tokens.refresh_token,
      refresh_token_changed: !!before?.refresh_token && before.refresh_token !== tokens.refresh_token,
      expires_in: tokens.expires_in ?? null,
      token_type: tokens.token_type,
    });
    write({ tokens });
  }
  redirectToAuthorization(url: URL) {
    console.log("[승인 필요] 브라우저에서 노션 승인 화면을 엽니다. 자동으로 안 열리면 아래 주소를 직접 여세요.");
    console.log(url.toString());
    // shell을 거치지 않아 URL의 & 문자가 깨지지 않는다.
    spawn("rundll32", ["url.dll,FileProtocolHandler", url.toString()], { stdio: "ignore", detached: true }).unref();
  }
  saveCodeVerifier(verifier: string) {
    write({ verifier });
  }
  codeVerifier() {
    const v = read().verifier;
    if (!v) throw new Error("code verifier 없음");
    return v;
  }
}

function waitForCode(): Promise<string> {
  const { pathname, port } = new URL(REDIRECT);
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", REDIRECT);
      if (url.pathname !== pathname) {
        res.writeHead(404).end();
        return;
      }
      const error = url.searchParams.get("error");
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const fail = (msg: string) => {
        res.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end(msg);
        server.close();
        reject(new Error(msg));
      };
      if (error) return fail(`승인 거부/오류: ${error}`);
      if (!code) return fail("code 없음");
      if (state !== read().state) return fail("state 불일치(CSRF 방어)");
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("노션 승인 완료. 이 창을 닫아도 됩니다.");
      server.close();
      resolve(code);
    });
    server.listen(Number(port), "localhost");
    setTimeout(() => {
      server.close();
      reject(new Error("5분 안에 승인하지 않아 중단"));
    }, 5 * 60_000).unref();
  });
}

function makeClient(provider: FileProvider) {
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider: provider });
  const client = new Client({ name: "ai-news-collector-prototype", version: "0.0.1" });
  return { transport, client };
}

async function connect(provider: FileProvider) {
  const first = makeClient(provider);
  try {
    await first.client.connect(first.transport);
    return first;
  } catch (e) {
    if (!(e instanceof UnauthorizedError)) throw e;
    console.log("[인증 필요] UnauthorizedError → 사용자 승인 대기");
    const code = await waitForCode();
    await first.transport.finishAuth(code);
    const second = makeClient(provider);
    await second.client.connect(second.transport);
    return second;
  }
}

async function main() {
  const mode = process.argv[2];
  if (mode === "refresh-test") {
    // 만료된 토큰 상황을 만든다: access token만 무효 값으로 바꾸고 refresh token은 그대로 둔다.
    const s = read();
    if (!s.tokens?.refresh_token) throw new Error("저장된 refresh token이 없습니다. 먼저 auth를 실행하세요.");
    write({ tokens: { ...s.tokens, access_token: "invalid-access-token-for-refresh-test" } });
    console.log("[리프레시 테스트] access token을 무효 값으로 바꿨습니다(refresh token 유지).");
  }

  const provider = new FileProvider();
  const { client } = await connect(provider);
  console.log("[연결] MCP 연결 성공. 토큰 저장/갱신 횟수:", refreshedCount);

  if (mode === "auth" || mode === "refresh-test") {
    const { tools } = await client.listTools();
    console.log(`[도구 ${tools.length}개]`, tools.map((t) => t.name).join(", "));
    if (mode === "refresh-test") {
      console.log("[리프레시 결과] 새 access token이 무효 값이 아님:", read().tokens?.access_token !== "invalid-access-token-for-refresh-test");
    }
  }

  if (mode === "tools") {
    if (!DATABASE_ID) throw new Error("NOTION_DATABASE_ID를 지정하세요.");
    const r = await client.callTool({ name: "notion-fetch", arguments: { id: DATABASE_ID } });
    const text = JSON.stringify(r.content).slice(0, 300);
    console.log("[notion-fetch 결과 앞부분]", text);
  }

  if (mode === "save-test") {
    if (!DATA_SOURCE_ID) throw new Error("PROTO_DATA_SOURCE_ID를 지정하세요.");
    const r = await client.callTool({
      name: "notion-create-pages",
      arguments: {
        parent: { type: "data_source_id", data_source_id: DATA_SOURCE_ID },
        pages: [
          {
            properties: {
              제목: "[프로토타입] 서버 OAuth 저장 테스트 - 삭제 예정",
              요약: "금액 $320 million, 비율 12.5%",
              카테고리: "테스트",
              "원문 제목": "[TEST] Server-side OAuth save",
              "원문 URL": "https://example.com/test-notion-save-3",
              출처: "TechCrunch",
              "date:발행일:start": "2026-12-08",
              "date:발행일:is_datetime": 0,
              "AI 번역·요약": "__YES__",
              "숫자 확인 필요": "__NO__",
            },
          },
        ],
        allow_async: false,
      },
    });
    console.log("[notion-create-pages 결과]", JSON.stringify(r.content).slice(0, 600));
  }

  await client.close();
}

main().catch((e) => {
  console.error("[실패]", e instanceof Error ? `${e.name}: ${e.message}` : e);
  process.exit(1);
});
