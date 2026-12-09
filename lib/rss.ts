import "server-only";
import Parser from "rss-parser";
import type { Feed } from "@/lib/feeds";

const FEED_TIMEOUT_MS = 10_000;
// 비정상적으로 큰 응답은 파싱하지 않는다.
const MAX_FEED_CHARS = 5_000_000;
// 발췌문 길이 상한. 원문 전문은 저장하지 않는다 (PRD R4).
export const EXCERPT_MAX_CHARS = 500;

// 앱을 밝히는 User-Agent. 브라우저나 다른 도구인 척하지 않는다.
const USER_AGENT = "ai-news-collector/0.1 (RSS reader)";

// message는 화면에 그대로 보여줘도 되는 짧은 문구만 담는다(내부 정보·연결 정보 제외).
export class FeedError extends Error {}

export type FeedItem = {
  url: string;
  title: string;
  // RSS가 제공한 발췌문(HTML 제거, 길이 제한). 없으면 빈 문자열.
  excerpt: string;
  // 발행일이 없거나 해석할 수 없으면 null. 없는 날짜를 만들지 않는다.
  publishedAt: Date | null;
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

// HTML을 일반 텍스트로 바꾼다. 태그를 먼저 지우고 나서 엔티티를 풀어, 본문에 적힌 "&lt;b&gt;"가 태그로 되살아나지 않게 한다.
export function toPlainText(html: string): string {
  const stripped = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

// 길이 상한을 넘으면 단어 경계에서 자르고 "…"를 붙여 잘렸음을 드러낸다.
export function toExcerpt(html: string | undefined): string {
  if (!html) return "";
  const text = toPlainText(html);
  if (text.length <= EXCERPT_MAX_CHARS) return text;
  const cut = text.slice(0, EXCERPT_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > EXCERPT_MAX_CHARS - 100 ? cut.slice(0, lastSpace) : cut;
  return `${base.trimEnd()}…`;
}

// 피드 하나를 받아 정규화한다. 실패하면 FeedError를 던진다.
export async function fetchFeed(feed: Feed): Promise<FeedItem[]> {
  let response: Response;
  try {
    response = await fetch(feed.url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8",
      },
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new FeedError(`응답 시간 초과(${FEED_TIMEOUT_MS / 1000}초)`);
    }
    throw new FeedError("연결 실패");
  }

  if (!response.ok) throw new FeedError(`HTTP ${response.status}`);

  const xml = await response.text();
  if (xml.length > MAX_FEED_CHARS) throw new FeedError("응답이 너무 큼");

  let parsed: Awaited<ReturnType<Parser["parseString"]>>;
  try {
    parsed = await new Parser().parseString(xml);
  } catch {
    throw new FeedError("XML 형식 오류");
  }

  return parsed.items.flatMap((item): FeedItem[] => {
    const url = item.link?.trim();
    const title = item.title?.trim();
    // 링크나 제목이 없으면 카드를 만들 수 없다.
    if (!url || !title) return [];

    const published = item.isoDate ? new Date(item.isoDate) : null;
    return [
      {
        url,
        title,
        // 전문(content:encoded)은 읽지 않는다. summary가 없는 Atom은 content를 쓰되 길이를 제한한다.
        excerpt: toExcerpt(item.summary ?? item.content),
        publishedAt: published && !Number.isNaN(published.getTime()) ? published : null,
      },
    ];
  });
}
