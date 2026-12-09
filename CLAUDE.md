# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 현재 상태

`PRD.md`(초안 v0.1)에 정의된 "AI 뉴스 수집·요약 앱"을 단계적으로 구현 중이다. 기능을 구현하기 전에 `PRD.md`를 먼저 읽는다. 구현 순서는 PRD 11장, 검증 기준은 12장을 따른다.

- **구현됨:** Clerk 로그인, Drizzle + Neon 스키마(`db/schema.ts`), RSS 수집(`lib/rss.ts`, `lib/ingest.ts`), 대시보드 카드 목록·카테고리 필터·페이지 나누기(`app/dashboard/`), Claude 번역·요약·분류(`lib/ai/`, `app/api/news/translate/route.ts`).
- **키워드 검색:** 칩 줄 오른쪽 끝 검색창(좁은 화면은 칩 아래)(`app/dashboard/search-bar.tsx`) → 주소 `?q=` → 서버 쿼리(`lib/articles.ts`의 `buildWhere`, ILIKE 부분 일치·대소문자 무시). 대상은 한국어 제목·한국어 요약·원문 제목(번역 전 기사는 요약 칸의 RSS 발췌). 띄어쓰기로 나눈 단어는 모두 포함(AND), 카테고리 필터와 함께 적용된다. 입력 규칙은 `lib/search-rules.ts`(100자, 10단어, LIKE 특수 문자 이스케이프)이며 서버가 다시 정리한다. 주소는 `app/dashboard/dashboard-href.ts`로만 만든다(칩·페이지 이동이 `q`를 유지).
- **카테고리 추가:** 칩 줄 끝의 "+ 카테고리 추가" 모달(`app/dashboard/add-category-button.tsx`) → `POST /api/categories` → `lib/categories.ts`. 입력 규칙은 `lib/category-rules.ts`(이름 필수 20자, 설명 선택 200자, 한 줄로 정리, "전체" 예약, 이름 중복은 대소문자 무시)이며 서버가 다시 검증한다. 설명은 Claude 분류 프롬프트에 들어가므로 한 줄로 합친다.
- **노션 저장:** 카드의 "뉴스 저장"(`app/dashboard/save-news-button.tsx`) → `POST /api/notion/save` → `lib/notion/save.ts`. 앱이 노션 MCP(`mcp.notion.com`)에 자기 OAuth로 붙는다(Claude Code에 등록한 Notion MCP와 별개). 연결은 `/settings/notion`(`/api/notion/connect`·`callback`·`disconnect`), 토큰은 `notion_connection`에 암호화 저장. 대상 DB는 `NOTION_DATABASE_ID`이며 연결 후 처음 한 번 속성을 검사해 data source ID를 기록한다(속성 정의: `lib/notion/mapping.ts`의 `REQUIRED_PROPERTIES`). 번역 완료(`done`) 기사만 저장한다. 중복 방지는 기사 행 잠금 + 앱 기록(`notion_page_id`) + 노션의 같은 "원문 URL" 행 조회. `.env.local`의 `Notion_API_token`은 쓰지 않는다.
- **미구현:** 카테고리 수정·삭제 화면(`/categories`), 재분류(F6 다시 분류), PRD F8의 "상위 페이지 지정 후 DB 자동 생성"(기존 DB를 쓰기로 결정). shadcn/ui도 아직 없다. 카테고리를 추가해도 **이미 저장된 기사는 자동으로 다시 분류되지 않는다**(재분류는 비용이 들어 별도 기능으로 둔다).
- 테스트 러너는 없다. 숫자 검증은 `npx tsx scripts/test-number-check.ts`, 카테고리 입력 규칙은 `npx tsx --conditions=react-server scripts/test-category-rules.ts`, 노션 저장 값·결과 해석은 `npx tsx --conditions=react-server scripts/test-notion-mapping.ts`, 검색 입력 규칙·대시보드 주소는 `npx tsx scripts/test-search-rules.ts`로 확인한다.

### 번역·요약·분류 흐름

1. `POST /api/news/fetch`는 신규 URL만 `translation_status='pending'`으로 저장한다(Claude 호출 없음).
2. `POST /api/news/translate`가 pending 기사를 6건씩(동시 3개) Claude로 처리하고, 화면(`fetch-news-button.tsx`)이 `remaining`이 0이 될 때까지 반복 호출한다. 기사 하나가 끝날 때마다 바로 저장하며, 실패한 기사는 `failed`로 남고 사용자가 "실패 건 다시 시도"를 눌러야 다시 처리된다(자동 재호출 없음, 비용 통제).
3. 숫자 검증(`lib/ai/number-check.ts`)은 **원문 표기 그대로 일치**만 통과로 본다. 단위 환산(`$320 million` → `3억 2천만 달러`)이나 숫자 생략은 "숫자 확인 필요"가 된다.
4. 모델은 `ANTHROPIC_MODEL`(없으면 `claude-haiku-5-5`). 키·권한·모델명 오류(`AiConfigError`)는 기사 실패가 아니라 요청 전체 중단(503)으로 처리한다.

## 명령어

패키지 매니저는 npm이다.

```bash
npm run dev          # 개발 서버 (http://localhost:3000)
npm run build        # 프로덕션 빌드
npm start            # 빌드 결과 실행
npm run lint         # eslint (eslint 10, flat config: eslint.config.mjs)
npx tsc --noEmit     # 타입 검사
npx next typegen     # 라우트/Layout/Page 타입 생성
```

`LayoutProps` 같은 전역 타입은 Next.js가 `.next/types`에 생성한다. `.next/`가 없거나 오래된 상태(클론 직후 등)에서 `tsc`를 돌리면 `Cannot find name 'LayoutProps'` 오류가 나므로, 먼저 `npx next typegen`(또는 `dev`/`build`)을 실행한다.

## Next.js 버전 주의

Next.js 16.x / React 19.x / Tailwind 4.x다. 학습 데이터와 다른 API·규칙이 있을 수 있으므로, 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 관련 가이드를 읽는다(`AGENTS.md`의 지침과 동일). `next dev`/`next build`가 출력하는 업그레이드 안내도 따른다(사용자가 거절하지 않은 경우).

- import 별칭은 `@/*` (프로젝트 루트 기준, `src/` 디렉터리 없음).
- 스타일은 Tailwind 4 방식이며 진입점은 `app/globals.css`다.
- UI를 만들거나 고치기 전에 `ui.md`를 먼저 읽는다. 대시보드 레이아웃, 카테고리 칩·추가 버튼, 뉴스 카드 구조, 색상·타이포·간격 토큰(라이트 전용)이 정의되어 있다.

## PRD에서 구조에 영향을 주는 제약

여러 파일에 걸쳐 지켜야 하는 규칙만 요약한다. 상세는 PRD를 본다.

- **정확성·규제 요건:** 규제 준수와 숫자 정확성이 최우선이다(PRD 7장, R1~R7).
  - Claude 프롬프트에 금액·퍼센트·날짜·수량을 원문 그대로 유지하라고 명시한다.
  - 요약 후 원문 숫자 토큰이 요약에 있는지 비교해 `numberCheckFlag`를 세운다.
  - 모든 카드에 원문 제목·링크·출처와 "AI 번역·요약" 표기를 노출한다.
  - 기사 원문 전문은 저장하지 않고 RSS 발췌만 쓴다. 원문 페이지를 크롤링하지 않는다.
- **인증은 서버에서 재검증:** 모든 페이지와 `/api/*`에서 Clerk 로그인을 서버 측에서 다시 검사한다. 가입은 초대/허용 목록으로 제한한다.
- **비밀값은 서버 전용:** `ANTHROPIC_API_KEY`와 노션 토큰은 클라이언트에 노출하지 않는다. 노션 토큰은 `NOTION_TOKEN_ENC_KEY`로 암호화해 DB에 저장한다.
- **비용 통제:** DB에 이미 있는 URL(`articles.url` unique)은 Claude를 호출하지 않는다. 재분류 전에 대상 건수를 안내한다.
- **카테고리 규칙:** Claude는 등록된 카테고리 중 정확히 1개만 고르고, 없으면 "기타"(`isFallback`, 삭제 불가)로 분류한다. 카테고리 삭제 시 해당 기사는 "기타"로 이동한다.
- **서버리스 실행 시간:** 뉴스 가져오기·재분류는 동시 실행 수를 제한하고 배치로 나누며, 일부 기사가 실패해도 나머지는 저장한다(부분 실패 허용).
- **모델:** 기본값은 `claude-haiku-5-5`이며 환경변수로 바꿀 수 있게 한다. (PRD F3의 `claude-sonnet-5-5`에서 변경)
- **노션 연동:** 노션 MCP 서버(`mcp.notion.com`) + OAuth가 계획이나 서버사이드 사용이 불확실해 프로토타입으로 먼저 검증한다. 불안정해도 **노션 공식 API로 임의 전환하지 않고 사용자에게 먼저 확인한다**(PRD 10장).

## 작업 방식

- 조직 지침: 답변·작업 전에 정확한 요구사항을 질문으로 확인한다. 숫자는 항상 정확해야 한다.
- 두 RSS 주소의 유효성(200 + 유효 XML)은 구현 시작 시 확인해야 하는 항목이다(PRD 3장).

## 새 기능 개발 워크플로 (`/news-workflow`)

새 기능은 `/news-workflow [브랜치-이름]`으로 시작한다. 정의 파일은 `.claude/commands/news-workflow.md`다.

1. 현재 브랜치가 `main`인지 확인한다. 아니면 경고하고 main으로 이동할지 묻는다.
2. 인자로 받은 이름으로 새 브랜치를 만든다. 이름이 없으면 개발할 기능을 묻고 영어 소문자-하이픈 형식의 이름을 제안한다.
3. "이제 개발을 시작하세요!"라고 안내하고 이 파일의 기술 스택과 컨벤션을 요약해 준다.
4. 사용자가 `완료` 또는 `done`을 입력하면 변경 파일 목록을 보여주고 커밋 메시지를 제안한다. 사용자가 확인하면 커밋하고 `git merge --no-ff`로 main에 병합한다. 충돌이 나면 멈추고 사용자에게 묻는다.
5. 작업 내용을 요약하고, 병합된 로컬 기능 브랜치를 삭제할지 묻는다. 원격 push는 하지 않는다.
