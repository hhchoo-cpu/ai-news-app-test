import "server-only";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { notionConnection } from "@/db/schema";
import type { db } from "@/lib/db";
import { getNotionRedirectUrl, PENDING_AUTH_TTL_MS } from "./config";
import { decryptSecret, encryptSecret } from "./crypto";

// 사용자가 노션에서 다시 승인해야 하는 상태(리프레시 실패, 취소된 연결 등).
export class NotionReauthRequiredError extends Error {
  constructor(message = "노션 연결이 만료되었거나 취소되었습니다. 설정에서 다시 연결해 주세요.") {
    super(message);
    this.name = "NotionReauthRequiredError";
  }
}

export class NotionNotConnectedError extends Error {
  constructor(message = "노션이 연결되어 있지 않습니다.") {
    super(message);
    this.name = "NotionNotConnectedError";
  }
}

// db 또는 db.transaction의 tx. 갱신은 행 잠금을 잡은 트랜잭션 안에서 실행한다.
type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete">;

// 암호화 purpose(AAD). 칼럼끼리 값을 바꿔 넣어도 복호화되지 않게 한다.
const PURPOSE = {
  client: "notion_connection.client_info",
  tokens: "notion_connection.tokens",
  verifier: "notion_connection.pending_verifier",
} as const;

const ROW_ID = 1;

export type ProviderOptions = {
  // 승인 화면으로 보낼 수 있는 흐름(연결 시작/콜백)이면 true. 서버 내부 갱신·호출이면 false.
  interactive: boolean;
  // 연결을 시작/완료하는 사용자(Clerk userId). interactive일 때만 필요하다.
  userId?: string;
};

// MCP SDK의 OAuthClientProvider를 Neon DB(notion_connection 단일 행)로 구현한다.
// 서버리스는 메모리를 유지하지 못하므로 클라이언트 등록·토큰·PKCE 값을 모두 DB에 둔다.
export class DbOAuthProvider implements OAuthClientProvider {
  // interactive 흐름에서 SDK가 만든 승인 주소. 호출한 라우트가 이 주소로 리다이렉트한다.
  authorizationUrl: URL | null = null;
  // 비대화형 흐름에서 SDK가 무효화를 요청한 범위. 트랜잭션이 롤백돼도 호출자가 별도로 반영할 수 있게 기록한다.
  invalidated: Array<"all" | "client" | "tokens" | "verifier" | "discovery"> = [];

  private generatedState: string | null = null;

  constructor(
    private readonly ex: Executor,
    private readonly opts: ProviderOptions,
  ) {}

  get redirectUrl(): string {
    return getNotionRedirectUrl();
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "AI 뉴스 수집기",
      redirect_uris: [getNotionRedirectUrl()],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      // 공개 클라이언트(PKCE). 노션이 client secret을 주지 않는다.
      token_endpoint_auth_method: "none",
    };
  }

  state(): string {
    this.generatedState = randomBytes(24).toString("hex");
    return this.generatedState;
  }

  private async row() {
    const [row] = await this.ex.select().from(notionConnection).where(eq(notionConnection.id, ROW_ID));
    return row;
  }

  async clientInformation(): Promise<OAuthClientInformationMixed | undefined> {
    const row = await this.row();
    if (!row) return undefined;
    return JSON.parse(decryptSecret(row.clientInfoEnc, PURPOSE.client)) as OAuthClientInformationMixed;
  }

  async saveClientInformation(client: OAuthClientInformationMixed): Promise<void> {
    const clientInfoEnc = encryptSecret(JSON.stringify(client), PURPOSE.client);
    await this.ex
      .insert(notionConnection)
      .values({
        id: ROW_ID,
        clientInfoEnc,
        connectedByUserId: this.opts.userId ?? "system",
      })
      .onConflictDoUpdate({
        target: notionConnection.id,
        set: { clientInfoEnc, updatedAt: new Date() },
      });
  }

  async tokens(): Promise<OAuthTokens | undefined> {
    const row = await this.row();
    if (!row?.tokensEnc) return undefined;
    const tokens = JSON.parse(decryptSecret(row.tokensEnc, PURPOSE.tokens)) as OAuthTokens;
    // 저장 시점의 expires_in은 의미가 없으므로 남은 시간으로 바꿔 돌려준다.
    if (row.tokenExpiresAt) {
      tokens.expires_in = Math.max(0, Math.floor((row.tokenExpiresAt.getTime() - Date.now()) / 1000));
    }
    return tokens;
  }

  async saveTokens(tokens: OAuthTokens): Promise<void> {
    const now = new Date();
    const set: Partial<typeof notionConnection.$inferInsert> = {
      tokensEnc: encryptSecret(JSON.stringify(tokens), PURPOSE.tokens),
      tokenExpiresAt: tokens.expires_in ? new Date(now.getTime() + tokens.expires_in * 1000) : null,
      updatedAt: now,
    };
    if (this.opts.interactive) {
      // 사용자가 승인을 마친 시점: 연결자·연결 시각을 갱신하고 승인 진행용 값을 비운다.
      set.connectedByUserId = this.opts.userId ?? "system";
      set.connectedAt = now;
      set.pendingState = null;
      set.pendingVerifierEnc = null;
      set.pendingStartedAt = null;
    }
    await this.ex.update(notionConnection).set(set).where(eq(notionConnection.id, ROW_ID));
  }

  redirectToAuthorization(authorizationUrl: URL): void {
    // 서버 내부 갱신 중에 승인 화면이 필요해졌다면 사용자 재연결이 필요한 상태다.
    if (!this.opts.interactive) throw new NotionReauthRequiredError();
    this.authorizationUrl = authorizationUrl;
  }

  async saveCodeVerifier(codeVerifier: string): Promise<void> {
    if (!this.opts.interactive) return;
    await this.ex
      .update(notionConnection)
      .set({
        pendingVerifierEnc: encryptSecret(codeVerifier, PURPOSE.verifier),
        pendingState: this.generatedState,
        pendingStartedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(notionConnection.id, ROW_ID));
  }

  async codeVerifier(): Promise<string> {
    const row = await this.row();
    if (!row?.pendingVerifierEnc || !row.pendingStartedAt) {
      throw new Error("진행 중인 노션 승인이 없습니다. 연결을 처음부터 다시 시작해 주세요.");
    }
    if (Date.now() - row.pendingStartedAt.getTime() > PENDING_AUTH_TTL_MS) {
      throw new Error("노션 승인 시간이 지났습니다. 연결을 처음부터 다시 시작해 주세요.");
    }
    return decryptSecret(row.pendingVerifierEnc, PURPOSE.verifier);
  }

  async invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier" | "discovery"): Promise<void> {
    this.invalidated.push(scope);
    // 트랜잭션 안(비대화형)에서는 실패 시 롤백되므로 여기서 지우지 않고, 호출자가 밖에서 반영한다.
    if (!this.opts.interactive) return;
    await applyInvalidation(this.ex, scope);
  }
}

export async function applyInvalidation(
  ex: Executor,
  scope: "all" | "client" | "tokens" | "verifier" | "discovery",
): Promise<void> {
  if (scope === "all" || scope === "client") {
    // 클라이언트 정보가 무효면 행 전체가 의미 없다. 지우고 다음 연결에서 새로 등록한다.
    await ex.delete(notionConnection).where(eq(notionConnection.id, ROW_ID));
  } else if (scope === "tokens") {
    await ex
      .update(notionConnection)
      .set({ tokensEnc: null, tokenExpiresAt: null, updatedAt: new Date() })
      .where(eq(notionConnection.id, ROW_ID));
  } else if (scope === "verifier") {
    await ex
      .update(notionConnection)
      .set({ pendingVerifierEnc: null, pendingState: null, pendingStartedAt: null, updatedAt: new Date() })
      .where(eq(notionConnection.id, ROW_ID));
  }
}
