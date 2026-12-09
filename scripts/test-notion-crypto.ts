// 노션 토큰 암호화 검증: npx tsx --conditions=react-server --env-file=.env.local scripts/test-notion-crypto.ts
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, NotionCryptoError } from "@/lib/notion/crypto";

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
}
function throwsCrypto(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch (e) {
    return e instanceof NotionCryptoError;
  }
}

const secret = JSON.stringify({ access_token: "tok_한글_$320 million_12.5%", refresh_token: "r".repeat(80) });
const stored = encryptSecret(secret, "p.tokens");

check("왕복: 복호화하면 원문과 같다(한글·기호 포함)", decryptSecret(stored, "p.tokens") === secret);
check("저장 문자열에 평문이 들어 있지 않다", !stored.includes("tok_") && !stored.includes("r".repeat(20)));
check("같은 값을 두 번 암호화하면 결과가 다르다(IV 무작위)", encryptSecret(secret, "p.tokens") !== stored);
check("purpose가 다르면 복호화에 실패한다(칼럼 바꿔치기 방지)", throwsCrypto(() => decryptSecret(stored, "p.client")));

const parts = stored.split(".");
const tampered = [parts[0], parts[1], Buffer.from("x" + parts[2]).toString("base64url"), parts[3]].join(".");
check("암호문을 바꾸면 복호화에 실패한다(변조 탐지)", throwsCrypto(() => decryptSecret(tampered, "p.tokens")));
check("형식이 틀린 값은 거부한다", throwsCrypto(() => decryptSecret("not-encrypted", "p.tokens")));
check("버전이 다른 값은 거부한다", throwsCrypto(() => decryptSecret(["v0", ...parts.slice(1)].join("."), "p.tokens")));

const original = process.env.NOTION_TOKEN_ENC_KEY;
process.env.NOTION_TOKEN_ENC_KEY = randomBytes(32).toString("base64");
check("키가 다르면 복호화에 실패한다", throwsCrypto(() => decryptSecret(stored, "p.tokens")));
process.env.NOTION_TOKEN_ENC_KEY = randomBytes(16).toString("base64");
check("키 길이가 32바이트가 아니면 거부한다", throwsCrypto(() => encryptSecret("x", "p")));
delete process.env.NOTION_TOKEN_ENC_KEY;
check("키가 없으면 거부한다", throwsCrypto(() => encryptSecret("x", "p")));
process.env.NOTION_TOKEN_ENC_KEY = original;

console.log(failed === 0 ? "\n모두 통과" : `\n${failed}건 실패`);
process.exit(failed === 0 ? 0 : 1);
