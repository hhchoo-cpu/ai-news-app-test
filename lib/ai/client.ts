import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// 모델 기본값. ANTHROPIC_MODEL 환경변수로 바꿀 수 있다 (PRD F3).
export const DEFAULT_MODEL = "claude-haiku-5-5";

export function getModel(): string {
  const fromEnv = process.env.ANTHROPIC_MODEL?.trim();
  return fromEnv ? fromEnv : DEFAULT_MODEL;
}

// API 키는 서버에서만 읽는다(ANTHROPIC_API_KEY). NEXT_PUBLIC_ 접두사를 붙이지 않는다 (PRD R5).
// SDK가 환경변수를 직접 읽으므로 키 값을 코드에서 다루지 않는다.
let client: Anthropic | null = null;

export function getClient(): Anthropic {
  // 키가 비어 있으면 요청을 보내기 전에 설정 오류로 알린다. (.env.local에 항목만 있고 값이 빈 경우 포함)
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new AiConfigError("ANTHROPIC_API_KEY가 설정되지 않았습니다.");
  }
  client ??= new Anthropic();
  return client;
}

// 키 누락·권한 오류처럼 기사 하나의 문제가 아니라 설정 문제일 때 쓴다.
// 이때는 기사를 실패 처리하지 않고(재시도 횟수를 소모하지 않고) 요청 전체를 중단한다.
export class AiConfigError extends Error {}
