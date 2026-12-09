// 카테고리 입력 규칙. 서버(lib/categories.ts)와 추가 모달이 같은 규칙을 쓰도록 server-only가 아닌 파일에 둔다.
// 이름과 설명은 Claude 프롬프트에 들어가므로 한 줄로 정리하고 길이를 제한한다 (lib/ai/prompt.ts).

export const CATEGORY_NAME_MAX = 20;
export const CATEGORY_DESCRIPTION_MAX = 200;

// "전체"는 목록 맨 앞의 필터 칩 이름이라 카테고리 이름으로 쓰면 헷갈린다.
const RESERVED_NAMES = ["전체"];

// 줄바꿈·탭·연속 공백을 공백 하나로 합치고 앞뒤를 자른다. 제어 문자는 제거한다.
function toSingleLine(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeCategoryName(value: string): string {
  return toSingleLine(value);
}

export function normalizeCategoryDescription(value: string): string {
  return toSingleLine(value);
}

export type CategoryField = "name" | "description";

export type CategoryInput =
  | { ok: true; name: string; description: string }
  | { ok: false; field: CategoryField; message: string };

// 문자 수는 사용자가 보는 글자 기준(코드 포인트)으로 센다. 이모지 등도 한 글자로 본다.
function charLength(value: string): number {
  return [...value].length;
}

export function validateCategoryInput(raw: { name: unknown; description: unknown }): CategoryInput {
  if (typeof raw.name !== "string") {
    return { ok: false, field: "name", message: "이름을 입력해 주세요." };
  }
  if (raw.description !== undefined && raw.description !== null && typeof raw.description !== "string") {
    return { ok: false, field: "description", message: "설명 형식이 올바르지 않습니다." };
  }

  const name = normalizeCategoryName(raw.name);
  const description = normalizeCategoryDescription(raw.description ?? "");

  if (name === "") {
    return { ok: false, field: "name", message: "이름을 입력해 주세요." };
  }
  if (charLength(name) > CATEGORY_NAME_MAX) {
    return { ok: false, field: "name", message: `이름은 ${CATEGORY_NAME_MAX}자 이하로 입력해 주세요.` };
  }
  if (RESERVED_NAMES.includes(name)) {
    return { ok: false, field: "name", message: `"${name}"은(는) 카테고리 이름으로 쓸 수 없습니다.` };
  }
  if (charLength(description) > CATEGORY_DESCRIPTION_MAX) {
    return {
      ok: false,
      field: "description",
      message: `설명은 ${CATEGORY_DESCRIPTION_MAX}자 이하로 입력해 주세요.`,
    };
  }

  return { ok: true, name, description };
}
