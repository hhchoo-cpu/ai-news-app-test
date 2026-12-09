import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { AiConfigError, getClient, getModel } from "@/lib/ai/client";
import { checkNumbers, type NumberCheck } from "@/lib/ai/number-check";
import {
  buildSystemPrompt,
  buildUserMessage,
  type ArticleInput,
  type CategoryOption,
} from "@/lib/ai/prompt";

// 번역 결과의 길이 상한(안전장치). 넘으면 비정상 응답으로 보고 실패 처리한다.
const MAX_TITLE_CHARS = 300;
const MAX_SUMMARY_CHARS = 1200;
// 제목·요약·카테고리만 담긴 짧은 JSON이라 넉넉히 잡는다.
const MAX_OUTPUT_TOKENS = 1500;

export type TranslateOutcome =
  | {
      ok: true;
      titleKo: string;
      summaryKo: string;
      // 등록된 카테고리 이름 중 하나 (스키마 enum으로 제한)
      category: string;
      numberCheck: NumberCheck;
    }
  | {
      ok: false;
      // 사용자에게 보여도 되는 짧은 사유. API 키·기사 본문·내부 오류 상세는 넣지 않는다.
      reason: string;
    };

function fail(reason: string): TranslateOutcome {
  return { ok: false, reason };
}

// 기사 1건 = Claude 호출 1회. 입력은 RSS 제목과 발췌문뿐이다(원문 페이지는 읽지 않는다, PRD F2).
export async function translateArticle(
  article: ArticleInput,
  categories: CategoryOption[],
): Promise<TranslateOutcome> {
  const names = categories.map((c) => c.name);
  if (names.length === 0) return fail("등록된 카테고리가 없습니다");

  // 카테고리를 등록 목록으로 제한한다. 모델이 목록 밖 이름을 만들 수 없다 (PRD F4).
  const schema = z.object({
    titleKo: z.string(),
    summaryKo: z.string(),
    category: z.enum(names as [string, ...string[]]),
  });

  try {
    const response = await getClient().messages.parse({
      model: getModel(),
      max_tokens: MAX_OUTPUT_TOKENS,
      system: buildSystemPrompt(categories),
      messages: [{ role: "user", content: buildUserMessage(article) }],
      // 번역·분류는 단순 작업이라 effort를 낮춰 비용을 줄인다. 품질은 샘플로 확인한다.
      output_config: { effort: "low", format: zodOutputFormat(schema) },
    });

    if (response.stop_reason === "refusal") return fail("모델이 응답을 거절했습니다");
    if (response.stop_reason === "max_tokens") return fail("응답이 중간에 잘렸습니다");

    const parsed = response.parsed_output;
    if (!parsed) return fail("응답 형식이 올바르지 않습니다");

    const titleKo = parsed.titleKo.trim();
    const summaryKo = parsed.summaryKo.trim();
    if (!titleKo || !summaryKo) return fail("번역 결과가 비어 있습니다");
    if (titleKo.length > MAX_TITLE_CHARS || summaryKo.length > MAX_SUMMARY_CHARS) {
      return fail("번역 결과가 비정상적으로 깁니다");
    }

    const numberCheck = checkNumbers(
      { title: article.originalTitle, excerpt: article.originalExcerpt },
      { titleKo, summaryKo },
    );

    return { ok: true, titleKo, summaryKo, category: parsed.category, numberCheck };
  } catch (error) {
    // 키·권한·모델명 오류는 기사 문제가 아니라 설정 문제다. 전체를 중단하도록 올려 보낸다.
    if (error instanceof AiConfigError) throw error;
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new AiConfigError("Anthropic API 인증에 실패했습니다. API 키를 확인하세요.");
    }
    if (error instanceof Anthropic.NotFoundError) {
      throw new AiConfigError("모델을 찾을 수 없습니다. ANTHROPIC_MODEL 값을 확인하세요.");
    }
    // 아래는 기사 단위 실패다. SDK가 이미 자동 재시도를 거쳤다.
    if (error instanceof Anthropic.RateLimitError) return fail("요청 한도를 초과했습니다");
    if (error instanceof Anthropic.APIConnectionError) return fail("Anthropic API에 연결하지 못했습니다");
    if (error instanceof Anthropic.APIError) return fail(`Anthropic API 오류 (${error.status})`);
    // 스키마 검증 실패 등. 기사 본문이 로그에 남지 않도록 오류 종류만 기록한다.
    console.error("[ai] 예상치 못한 오류", error instanceof Error ? error.name : typeof error);
    return fail("알 수 없는 오류");
  }
}

// 동시에 limit개까지만 실행한다 (서버리스 시간·API 한도 보호, PRD F2).
// 한 작업이 던지면 나머지는 계속 돌고, 마지막에 첫 오류를 다시 던진다.
export async function runPool<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  let firstError: unknown;
  let hasError = false;

  async function lane() {
    while (true) {
      // 설정 오류가 나면 새 작업을 시작하지 않는다.
      if (hasError) return;
      const index = next++;
      if (index >= items.length) return;
      try {
        await worker(items[index]);
      } catch (error) {
        if (!hasError) {
          hasError = true;
          firstError = error;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  if (hasError) throw firstError;
}
