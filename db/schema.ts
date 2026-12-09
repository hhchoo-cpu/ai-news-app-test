import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// TS는 camelCase, DB 컬럼은 snake_case다. lib/db.ts와 drizzle.config.ts의 casing 설정과 반드시 같아야 한다.

export const categories = pgTable(
  "categories",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    // 이름 중복 불허 (PRD F6)
    name: text().notNull().unique(),
    // 분류 기준 설명. Claude 프롬프트에 함께 전달한다 (PRD F4)
    description: text().notNull(),
    sortOrder: integer().notNull().default(0),
    // "기타" 여부. true인 행은 삭제할 수 없고 정확히 1개만 존재한다.
    isFallback: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // isFallback = true인 행은 최대 1개
    uniqueIndex("categories_single_fallback_idx").on(t.isFallback).where(sql`${t.isFallback}`),
  ],
);

// 번역·요약·분류 진행 상태. pending = Claude 처리 대상, done = 완료, failed = 실패(재시도 가능).
export const TRANSLATION_STATUSES = ["pending", "done", "failed"] as const;
export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];

export const articles = pgTable(
  "articles",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    // 출처(TechCrunch / The Verge). 피드 목록은 코드 상수라 DB에서 값을 제한하지 않는다.
    source: text().notNull(),
    // 원문 URL. 중복 제거 기준이며, 이미 있는 URL은 Claude를 호출하지 않는다.
    url: text().notNull().unique(),
    originalTitle: text().notNull(),
    // RSS 발췌문만 저장한다. 원문 전문은 저장하지 않는다 (PRD R4).
    originalExcerpt: text().notNull().default(""),
    // NULL = 아직 번역 전(미번역 기준). 없는 번역을 만들어 넣지 않는다.
    titleKo: text(),
    // 번역 전에는 RSS 발췌문이 임시로 들어 있다. Claude 단계에서 한국어 요약으로 덮어쓴다.
    summaryKo: text().notNull(),
    // RSS에 발행일이 없으면 NULL로 둔다. 없는 날짜를 만들어 넣지 않는다.
    publishedAt: timestamp({ withTimezone: true }),
    fetchedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // 카테고리 삭제 시 앱이 먼저 "기타"로 옮긴다. 옮기지 않고 지우면 DB가 막는다(restrict).
    categoryId: integer()
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    // 원문 숫자가 요약에 그대로 없을 때 true (PRD R2)
    numberCheckFlag: boolean().notNull().default(false),
    // Claude 처리 상태. 신규 기사는 pending으로 들어가고, pending만 Claude 호출 대상이다 (비용 통제).
    translationStatus: text({ enum: TRANSLATION_STATUSES }).notNull().default("pending"),
    // 실패할 때마다 1 증가. 상한을 넘으면 자동 대상에서 빠지고 사용자가 다시 시도할 때만 처리한다.
    translationAttempts: integer().notNull().default(0),
    // 마지막 실패 사유(짧은 분류 문구). API 키·기사 본문·내부 오류 상세는 넣지 않는다.
    translationError: text(),
    notionPageId: text(),
    notionSavedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    // 카테고리 필터 + 최신순 목록 (PRD F5)
    index("articles_category_published_idx").on(t.categoryId, t.publishedAt.desc()),
    // 전체 목록 최신순
    index("articles_published_idx").on(t.publishedAt.desc()),
    // 번역 대기 건을 빠르게 찾기 위한 부분 인덱스
    index("articles_translation_pending_idx")
      .on(t.translationStatus, t.publishedAt.desc())
      .where(sql`${t.translationStatus} <> 'done'`),
    check(
      "articles_translation_status_valid",
      sql`${t.translationStatus} in ('pending', 'done', 'failed')`,
    ),
    // 노션 저장 정보는 둘 다 있거나 둘 다 없어야 한다.
    check(
      "articles_notion_saved_consistent",
      sql`(${t.notionPageId} is null) = (${t.notionSavedAt} is null)`,
    ),
  ],
);

// 노션 연결 정보. 팀 공용 1개라서 행은 최대 1개다(id = 1 고정).
// 토큰·클라이언트 정보·PKCE verifier는 lib/notion/crypto.ts로 암호화한 문자열만 저장한다(PRD R5).
export const notionConnection = pgTable(
  "notion_connection",
  {
    id: integer().primaryKey().default(1),
    // 동적 클라이언트 등록 결과(JSON). 리프레시에 필요하다.
    clientInfoEnc: text().notNull(),
    // 승인 진행 중에는 NULL. 승인이 끝나면 채워진다.
    // access/refresh token과 issuer 등 SDK가 돌려받길 기대하는 토큰 객체 전체(JSON)를 암호화해 저장한다.
    tokensEnc: text(),
    tokenExpiresAt: timestamp({ withTimezone: true }),
    // 승인 시작 → 콜백 사이에만 쓰는 값. 콜백에서 확인한 뒤 비운다.
    pendingState: text(),
    pendingVerifierEnc: text(),
    pendingStartedAt: timestamp({ withTimezone: true }),
    // 대상 DB. 설정 화면에서 지정한다. 행을 만들 때 쓰는 건 data source ID다.
    databaseId: text(),
    dataSourceId: text(),
    databaseTitle: text(),
    // 연결한 사용자(Clerk userId)와 워크스페이스 이름
    connectedByUserId: text().notNull(),
    workspaceName: text(),
    connectedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("notion_connection_single_row", sql`${t.id} = 1`)],
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
