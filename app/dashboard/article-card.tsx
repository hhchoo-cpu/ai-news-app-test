import type { ArticleListItem } from "@/lib/articles";
import { SparkleIcon } from "../sparkle-icon";
import { DEFAULT_TONE, type Tone } from "./category-tone";
import { formatPublishedAt } from "./format";
import { SaveNewsButton } from "./save-news-button";

// RSS에서 온 URL이므로 http(s)만 링크로 만든다(javascript: 등 차단).
function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function ArticleCard({
  article,
  tone = DEFAULT_TONE,
  latest = false,
}: {
  article: ArticleListItem;
  tone?: Tone;
  // 목록에서 가장 최신인 기사(1페이지 첫 카드). "최신" 뱃지만 달고 크기는 다른 카드와 같다(ui.md 3.4).
  latest?: boolean;
}) {
  const linkable = isHttpUrl(article.url);
  // titleKo가 NULL이면 아직 번역 전이다. 이때 제목·요약은 RSS 원문(영어)이다.
  const translated = article.titleKo !== null;
  // Claude 처리에 실패해 재시도를 기다리는 기사. 번역 전 카드와 같은 원문(영어) 표시를 쓰되 배지로 구분한다.
  const translationFailed = !translated && article.translationStatus === "failed";

  return (
    // min-w-0 + overflow-wrap:anywhere — 공백 없는 긴 영문 토큰이 좁은 화면에서 카드 밖으로 넘치지 않게 한다.
    <article className="group/card relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 [overflow-wrap:anywhere] hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      {/* 호버 시 나타나는 상단 그라데이션 선(장식) */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-500 via-green-500 to-teal-500 opacity-0 transition-opacity group-hover/card:opacity-100"
      />

      <div className="flex flex-wrap items-center gap-2">
        {latest && (
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-700 to-green-700 px-2.5 py-0.5 text-xs font-medium text-white">
            <SparkleIcon className="size-3" />
            최신
          </span>
        )}
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone.badge}`}>
          {article.categoryName}
        </span>
        {!translated &&
          (translationFailed ? (
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
              번역 실패
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              번역 대기
            </span>
          ))}
        {article.numberCheckFlag && (
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
            숫자 확인 필요
          </span>
        )}
      </div>

      <h2
        lang={translated ? undefined : "en"}
        className="mt-3 line-clamp-3 break-keep text-lg font-semibold leading-snug text-slate-900"
      >
        {article.titleKo ?? article.originalTitle}
      </h2>
      {/* 요약은 잘라내지 않고 전부 표시한다(숫자 정확성). 번역 전에는 RSS 발췌문(영어)이며, 발췌문이 없으면 단락을 두지 않는다. */}
      {article.summaryKo !== "" && (
        <p
          lang={translated ? undefined : "en"}
          className="mt-2 break-keep text-[15px] leading-relaxed text-slate-600"
        >
          {article.summaryKo}
        </p>
      )}

      <div className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500">
        {linkable ? (
          // 세로 패딩으로 터치 영역을 40px 이상으로 키우고, 음수 마진으로 레이아웃 위치는 유지한다.
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="-my-2.5 block py-2.5 text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span className="line-clamp-2 hover:underline">{article.originalTitle}</span>
          </a>
        ) : (
          <span className="line-clamp-2">{article.originalTitle}</span>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5">
          <span>{article.source}</span>
          <span aria-hidden>·</span>
          <span>{formatPublishedAt(article.publishedAt)}</span>
          <span aria-hidden>·</span>
          {/* 규제 표기(PRD R3). 번역된 카드에는 "AI 번역·요약", 번역 전 카드에는 원문임을 밝힌다. ✦는 장식이다. */}
          {translated ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
              <SparkleIcon className="size-3.5" />
              AI 번역·요약
            </span>
          ) : (
            <span className="font-medium text-slate-600">번역 전 · 원문 발췌</span>
          )}
        </p>
      </div>

      {/* mt-auto: 같은 줄 카드의 버튼 줄 높이를 맞춘다(ui.md 3.4). 번역이 끝난 기사만 저장할 수 있다. */}
      <div className="mt-auto pt-4">
        <SaveNewsButton
          articleId={article.id}
          saved={article.notionPageId !== null}
          savable={translated && article.translationStatus === "done"}
        />
      </div>
    </article>
  );
}

// 처음 로딩 중에 보여주는 카드 모양 스켈레톤(ui.md 5장)
export function ArticleCardSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="space-y-3">
        <div className="skeleton h-5 w-20 rounded-full bg-slate-200" />
        <div className="skeleton h-5 w-full rounded bg-slate-200" />
        <div className="skeleton h-5 w-2/3 rounded bg-slate-200" />
        <div className="skeleton h-4 w-full rounded bg-slate-200" />
        <div className="skeleton h-4 w-full rounded bg-slate-200" />
        <div className="skeleton h-4 w-4/5 rounded bg-slate-200" />
      </div>
    </div>
  );
}
