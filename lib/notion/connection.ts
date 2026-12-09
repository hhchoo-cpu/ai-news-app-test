import "server-only";
import { eq } from "drizzle-orm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { auth, UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  InvalidClientError,
  InvalidGrantError,
  UnauthorizedClientError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { notionConnection } from "@/db/schema";
import { db } from "@/lib/db";
import { NOTION_MCP_URL, REFRESH_MARGIN_MS } from "./config";
import {
  applyInvalidation,
  DbOAuthProvider,
  NotionNotConnectedError,
  NotionReauthRequiredError,
} from "./oauth-provider";

const ROW_ID = 1;

export type NotionConnectionState =
  | "not_connected" // 연결한 적 없음
  | "pending" // 승인 진행 중(콜백 전)
  | "connected" // 사용 가능
  | "reauth_required"; // 연결했었지만 토큰이 무효 → 다시 승인 필요

// 화면에 보여줄 연결 상태. 토큰·클라이언트 정보 같은 비밀값은 포함하지 않는다.
export type NotionConnectionStatus = {
  state: NotionConnectionState;
  workspaceName: string | null;
  databaseId: string | null;
  dataSourceId: string | null;
  databaseTitle: string | null;
  connectedByUserId: string | null;
  connectedAt: Date | null;
};

export async function getConnectionStatus(): Promise<NotionConnectionStatus> {
  const [row] = await db.select().from(notionConnection).where(eq(notionConnection.id, ROW_ID));
  if (!row) {
    return {
      state: "not_connected",
      workspaceName: null,
      databaseId: null,
      dataSourceId: null,
      databaseTitle: null,
      connectedByUserId: null,
      connectedAt: null,
    };
  }
  const state: NotionConnectionState = row.tokensEnc
    ? "connected"
    : row.connectedAt
      ? "reauth_required"
      : row.pendingState
        ? "pending"
        : "not_connected";
  return {
    state,
    workspaceName: row.workspaceName,
    databaseId: row.databaseId,
    dataSourceId: row.dataSourceId,
    databaseTitle: row.databaseTitle,
    connectedByUserId: row.connectedByUserId,
    connectedAt: row.connectedAt,
  };
}

// 연결 해제: 행을 지운다. 노션 쪽 권한 취소는 사용자가 노션 설정에서 한다.
export async function disconnectNotion(): Promise<void> {
  await db.delete(notionConnection).where(eq(notionConnection.id, ROW_ID));
}

// 만료가 가까우면 refresh token으로 access token을 갱신한다.
// 노션은 갱신할 때마다 refresh token을 새 값으로 바꾼다(프로토타입에서 확인). 동시에 두 요청이 같은 refresh token을
// 쓰면 한쪽이 무효가 되어 연결이 끊긴다. 그래서 행 잠금(FOR UPDATE)을 잡은 트랜잭션 안에서 "다시 읽고 → 필요할 때만 갱신"한다.
// Neon pooler(트랜잭션 풀링)에서도 트랜잭션 잠금은 안전하다(세션 advisory lock은 아님).
export async function ensureFreshTokens(): Promise<void> {
  let reauthScope: Array<string> | null = null;
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(notionConnection)
        .where(eq(notionConnection.id, ROW_ID))
        .for("update");
      if (!row) throw new NotionNotConnectedError();
      if (!row.tokensEnc) throw new NotionReauthRequiredError();

      // 잠금을 기다리는 동안 다른 요청이 이미 갱신했을 수 있다. 잠금 뒤에 읽은 값으로 판단한다.
      const expiresAt = row.tokenExpiresAt?.getTime();
      if (expiresAt === undefined || expiresAt - Date.now() > REFRESH_MARGIN_MS) return;

      const provider = new DbOAuthProvider(tx, { interactive: false });
      try {
        const result = await auth(provider, { serverUrl: NOTION_MCP_URL });
        if (result !== "AUTHORIZED") throw new NotionReauthRequiredError();
      } catch (error) {
        // 노션이 명시적으로 거부한 경우. SDK는 이 오류를 그대로 던지므로(재시도도 같은 토큰으로 실패) 여기서 직접 구분한다.
        if (error instanceof InvalidGrantError) {
          reauthScope = ["tokens"];
          throw new NotionReauthRequiredError();
        }
        if (error instanceof InvalidClientError || error instanceof UnauthorizedClientError) {
          reauthScope = ["all"];
          throw new NotionReauthRequiredError();
        }
        reauthScope = provider.invalidated;
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof NotionReauthRequiredError) {
      const scopes = reauthScope as string[] | null;
      if (scopes === null) {
        // 갱신을 시도하기 전에 이미 토큰이 없던 경우. 상태만 그대로 알린다.
        throw error;
      }
      if (scopes.length === 0) {
        // 노션이 토큰을 거부한 게 아니다. SDK는 네트워크 오류 같은 일시적 실패도 "새 승인 필요"로 넘기는데,
        // 이때 토큰을 지우면 일시 장애만으로 재연결을 강요하게 된다. 토큰은 두고 재시도하게 한다.
        throw new Error("노션 토큰을 갱신하지 못했습니다. 잠시 후 다시 시도해 주세요.", { cause: error });
      }
      // 노션이 refresh token/클라이언트를 거부했다(취소된 연결 등). 트랜잭션이 롤백되었으므로 무효 처리는 밖에서 한다.
      // 이후 상태는 reauth_required가 되고 사용자가 다시 승인해야 한다.
      await applyInvalidation(db, scopes.includes("all") || scopes.includes("client") ? "all" : "tokens");
    }
    throw error;
  }
}

// 노션 MCP에 연결된 클라이언트를 돌려준다. 호출자가 끝나면 close()해야 하므로 보통 withNotionClient를 쓴다.
async function openNotionClient(): Promise<Client> {
  await ensureFreshTokens();
  const provider = new DbOAuthProvider(db, { interactive: false });
  const transport = new StreamableHTTPClientTransport(new URL(NOTION_MCP_URL), { authProvider: provider });
  const client = new Client({ name: "ai-news-collector", version: "0.1.0" });
  try {
    await client.connect(transport);
  } catch (error) {
    await client.close().catch(() => {});
    // 방금 갱신했는데도 인증이 필요하다는 건 연결이 취소됐다는 뜻이다.
    if (error instanceof UnauthorizedError) throw new NotionReauthRequiredError();
    throw error;
  }
  return client;
}

export async function withNotionClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = await openNotionClient();
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}
