"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  CATEGORY_DESCRIPTION_MAX,
  CATEGORY_NAME_MAX,
  validateCategoryInput,
  type CategoryField,
} from "@/lib/category-rules";

type FormError = { field: CategoryField | null; message: string };

function parseError(body: unknown, fallback: string): FormError {
  if (typeof body !== "object" || body === null) return { field: null, message: fallback };
  const message = "error" in body && typeof body.error === "string" ? body.error : fallback;
  const field =
    "field" in body && (body.field === "name" || body.field === "description") ? body.field : null;
  return { field, message };
}

const inputClass =
  "mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-[15px] text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600";

// ui.md 3.3 "카테고리 추가 동작". 네이티브 <dialog>의 showModal()이 Esc 닫기·포커스 가두기·배경 처리를 맡는다.
// 닫히면 브라우저가 열기 전 포커스(이 버튼)로 돌려주고, onClose에서 한 번 더 명시한다.
export function AddCategoryButton() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const titleId = useId();
  const nameId = useId();
  const nameErrorId = useId();
  const descriptionId = useId();
  const descriptionHelpId = useId();
  const descriptionErrorId = useId();

  function open() {
    setName("");
    setDescription("");
    setError(null);
    dialogRef.current?.showModal();
    nameRef.current?.focus();
  }

  function close() {
    dialogRef.current?.close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    // 서버가 같은 규칙으로 다시 검증한다. 여기서는 왕복 없이 바로 알려 주기 위한 편의 검사다.
    const checked = validateCategoryInput({ name, description });
    if (!checked.ok) {
      setError({ field: checked.field, message: checked.message });
      if (checked.field === "name") nameRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: checked.name, description: checked.description }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.status === 201) {
        close();
        // 서버 컴포넌트를 다시 그려 새 칩을 보여준다. 칩 순서는 서버가 정한다(기타는 항상 마지막).
        router.refresh();
      } else if (response.status === 401) {
        setError({ field: null, message: "로그인이 필요합니다. 다시 로그인해 주세요." });
      } else {
        const parsed = parseError(body, "카테고리를 추가하지 못했습니다.");
        setError(parsed);
        if (parsed.field === "name") nameRef.current?.focus();
      }
    } catch {
      setError({ field: null, message: "네트워크 오류로 카테고리를 추가하지 못했습니다." });
    } finally {
      setSubmitting(false);
    }
  }

  const nameError = error?.field === "name" ? error.message : null;
  const descriptionError = error?.field === "description" ? error.message : null;
  const formError = error && error.field === null ? error.message : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="relative inline-flex min-h-10 items-center rounded-full border border-dashed border-slate-300 px-4 text-sm font-medium text-slate-600 hover:border-emerald-700 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        + 카테고리 추가
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-modal="true"
        onClose={() => triggerRef.current?.focus()}
        // <dialog> 자체를 눌렀을 때만(= 배경 클릭) 닫는다. 내용 영역은 안쪽 div가 덮는다.
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border-0 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
      >
        <form onSubmit={submit} noValidate className="p-6">
          <h2 id={titleId} className="text-lg font-semibold text-slate-900">
            카테고리 추가
          </h2>

          <div className="mt-4">
            <label htmlFor={nameId} className="block text-sm font-medium text-slate-800">
              이름 <span className="text-slate-500">(필수, 최대 {CATEGORY_NAME_MAX}자)</span>
            </label>
            <input
              ref={nameRef}
              id={nameId}
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={submitting}
              autoComplete="off"
              aria-required="true"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : undefined}
              className={`${inputClass} ${nameError ? "border-red-500" : "border-slate-300"}`}
            />
            {nameError && (
              <p id={nameErrorId} role="alert" className="mt-1 text-sm text-red-700">
                {nameError}
              </p>
            )}
          </div>

          <div className="mt-4">
            <label htmlFor={descriptionId} className="block text-sm font-medium text-slate-800">
              설명 <span className="text-slate-500">(선택, 최대 {CATEGORY_DESCRIPTION_MAX}자)</span>
            </label>
            <textarea
              id={descriptionId}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={submitting}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={`${descriptionHelpId}${descriptionError ? ` ${descriptionErrorId}` : ""}`}
              className={`${inputClass} resize-y ${descriptionError ? "border-red-500" : "border-slate-300"}`}
            />
            <p id={descriptionHelpId} className="mt-1 break-keep text-sm text-slate-500">
              Claude가 기사를 이 카테고리로 분류할 때 기준으로 씁니다. 어떤 기사가 들어가는지 적으면
              분류 정확도가 올라갑니다.
            </p>
            {descriptionError && (
              <p id={descriptionErrorId} role="alert" className="mt-1 text-sm text-red-700">
                {descriptionError}
              </p>
            )}
          </div>

          {formError && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200"
            >
              {formError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-5 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? "추가하는 중…" : "추가"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
