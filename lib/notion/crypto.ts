import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// 노션 토큰 등 비밀값을 DB에 저장하기 전에 암호화한다(PRD R5). AES-256-GCM.
// 키는 NOTION_TOKEN_ENC_KEY(base64, 32바이트). 키가 바뀌면 저장된 값은 복호화할 수 없으므로 노션을 다시 연결해야 한다.
// 저장 형식: "v1.<iv>.<암호문>.<태그>" (각각 base64url). purpose를 AAD로 묶어, 다른 칼럼에 값을 바꿔 넣어도 복호화가 실패하게 한다.

const VERSION = "v1";

export class NotionCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotionCryptoError";
  }
}

function getKey(): Buffer {
  const raw = process.env.NOTION_TOKEN_ENC_KEY;
  if (!raw) throw new NotionCryptoError("NOTION_TOKEN_ENC_KEY가 설정되지 않았습니다.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new NotionCryptoError("NOTION_TOKEN_ENC_KEY는 base64로 인코딩한 32바이트여야 합니다.");
  }
  return key;
}

export function encryptSecret(plain: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  cipher.setAAD(Buffer.from(purpose, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, body, tag].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptSecret(stored: string, purpose: string): string {
  const [version, iv, body, tag, ...rest] = stored.split(".");
  if (version !== VERSION || !iv || !body || !tag || rest.length > 0) {
    throw new NotionCryptoError("저장된 값의 형식이 올바르지 않습니다.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from(purpose, "utf8"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error instanceof NotionCryptoError) throw error;
    // 키 불일치·변조 모두 여기로 온다. 원인 상세는 노출하지 않는다.
    throw new NotionCryptoError("저장된 값을 복호화하지 못했습니다. 노션을 다시 연결해야 할 수 있습니다.");
  }
}
