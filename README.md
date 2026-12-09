# AI 뉴스 수집기

해외 AI 뉴스를 RSS로 모아 Claude가 한국어로 번역·요약·분류하고, 카드 목록으로 보여주는 사내용 웹 앱입니다. 마음에 드는 뉴스는 버튼 하나로 노션 데이터베이스에 저장합니다.

## 주요 기능

- **뉴스 가져오기:** TechCrunch·The Verge의 AI 피드에서 지난 24시간 기사를 가져옵니다. 이미 저장된 URL은 건너뛰므로 다시 가져와도 Claude를 호출하지 않습니다.
- **번역·요약·분류:** Claude가 제목을 번역하고, RSS 발췌문을 3문장 이내로 요약하고, 등록된 카테고리 중 하나로 분류합니다. 맞는 카테고리가 없으면 "기타"로 분류합니다.
- **숫자 확인:** 원문의 금액·퍼센트·날짜·수량이 요약에 원문 표기 그대로 있는지 검사합니다. 없으면 카드에 "숫자 확인 필요"를 표시합니다.
- **대시보드:** 최신순 카드 목록, 카테고리 필터, 페이지 나누기(9개씩), 카테고리 추가.
- **노션 저장:** 카드의 "뉴스 저장" 버튼으로 기사 1건을 노션 데이터베이스에 1행으로 저장합니다. 저장하면 버튼이 "저장됨"으로 바뀌고, 같은 기사를 다시 저장해도 행이 하나만 생깁니다.

## 원칙

- **숫자 정확성:** 금액·퍼센트·날짜·수량은 환산·반올림하지 않고 원문 표기를 그대로 둡니다. 프롬프트로 지시하고, 결과를 다시 검사합니다.
- **출처 표기:** 모든 카드에 원문 제목·원문 링크·출처와 "AI 번역·요약" 표기를 보여줍니다.
- **원문 비저장:** 기사 원문 전문은 저장하거나 크롤링하지 않고 RSS 발췌문만 씁니다.
- **서버 전용 비밀값:** API 키와 노션 토큰은 서버에서만 씁니다. 노션 토큰은 AES-256-GCM으로 암호화해 DB에 저장합니다.
- **인증:** 모든 페이지와 `/api/*`에서 로그인을 서버 측에서 다시 검사합니다. 가입은 Clerk 초대·허용 목록으로 제한합니다(Clerk 대시보드에서 설정).

자세한 요구사항은 [PRD.md](PRD.md), 화면 규칙은 [ui.md](ui.md)를 참고하세요.

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 프레임워크 | Next.js 16 (App Router), React 19, TypeScript |
| 스타일 | Tailwind CSS 4, Pretendard 글꼴 |
| 로그인 | Clerk |
| 데이터베이스 | Neon Postgres + Drizzle ORM |
| 번역·요약·분류 | Claude API (`@anthropic-ai/sdk`), 기본 모델 `claude-haiku-5-5` |
| 노션 저장 | 노션 MCP 서버(`mcp.notion.com`) + OAuth (`@modelcontextprotocol/sdk`) |
| RSS | rss-parser |

## 시작하기

### 1. 준비물

- Node.js 20.9 이상, npm
- Clerk 애플리케이션
- Neon Postgres 데이터베이스
- Anthropic API 키
- (노션 저장을 쓰려면) 노션 워크스페이스와 저장용 데이터베이스

### 2. 설치와 환경변수

```bash
npm install
cp .env.example .env.local   # 값을 채운다
```

| 변수 | 설명 |
|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk 키 |
| `DATABASE_URL` | 앱 실행용 Neon **pooled** 연결 문자열 |
| `DATABASE_URL_UNPOOLED` | 마이그레이션용 Neon **direct** 연결 문자열 |
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `ANTHROPIC_MODEL` | 선택. 비우면 `claude-haiku-5-5` |
| `APP_URL` | 앱 주소(끝의 `/` 없이). 예: `http://localhost:3000` |
| `NOTION_TOKEN_ENC_KEY` | 노션 토큰 암호화 키(base64, 32바이트) |
| `NOTION_DATABASE_ID` | 뉴스를 저장할 노션 데이터베이스 ID |

암호화 키는 아래 명령으로 만들 수 있습니다.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

키를 바꾸면 이미 저장된 노션 연결 정보를 읽을 수 없으므로 노션을 다시 연결해야 합니다.

### 3. 데이터베이스

```bash
npm run db:migrate       # 스키마 반영
npm run db:check         # 연결 확인
npm run db:seed-sample   # 기본 카테고리(“기타” 포함)와 예제 기사 추가
```

번역·분류에는 "기타" 카테고리가 꼭 있어야 합니다. 현재는 `db:seed-sample`이 기본 카테고리 6개를 만드는 유일한 방법이며, 이때 **가상의 예제 기사 6건**도 함께 들어갑니다(URL이 `https://example.com/sample/`로 시작). 다시 실행해도 중복으로 들어가지 않습니다.

### 4. 실행

```bash
npm run dev
```

http://localhost:3000 에 접속해 로그인하면 대시보드(`/dashboard`)가 열립니다. **뉴스 가져오기**를 누르면 수집과 번역·요약이 이어서 진행됩니다.

## 노션 저장 설정

1. 노션에 아래 속성을 가진 데이터베이스를 만들고, 그 ID를 `NOTION_DATABASE_ID`에 넣습니다. 이름과 형식이 정확히 같아야 하며, 다르면 저장하지 않고 설정 화면에 알립니다.

   | 속성 | 형식 |
   |---|---|
   | 제목 | 제목(title) |
   | 요약 | 텍스트 |
   | 카테고리 | 텍스트 |
   | 원문 제목 | 텍스트 |
   | 원문 URL | URL |
   | 출처 | 선택(TechCrunch, The Verge) |
   | 발행일 | 날짜 |
   | AI 번역·요약 | 체크박스 |
   | 숫자 확인 필요 | 체크박스 |

2. 앱에서 `/settings/notion`에 들어가 **노션 연결하기**를 누르고, 노션 승인 화면에서 그 데이터베이스에 접근을 허용합니다. 팀이 함께 쓰는 연결 1개입니다.
3. 대시보드 카드의 **뉴스 저장**을 누릅니다. 번역·요약이 끝난 기사만 저장할 수 있습니다.

노션 OAuth 콜백 주소는 `${APP_URL}/api/notion/callback`입니다. 앱 주소가 바뀌면(로컬 → 배포 등) 노션을 다시 연결해야 합니다.

## 명령어

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm start` | 프로덕션 빌드와 실행 |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | 타입 검사(처음에는 `npx next typegen` 먼저) |
| `npm run db:generate` | 스키마 변경으로 마이그레이션 파일 생성 |
| `npm run db:migrate` | 마이그레이션 적용 |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:check` | DB 연결 확인 |
| `npm run db:seed-sample` | 기본 카테고리와 예제 기사 추가 |

### 검증 스크립트

별도 테스트 러너 없이 아래 스크립트로 확인합니다.

```bash
npx tsx --conditions=react-server scripts/test-number-check.ts    # 숫자 검증
npx tsx --conditions=react-server scripts/test-category-rules.ts  # 카테고리 입력 규칙
npx tsx --conditions=react-server scripts/test-notion-mapping.ts  # 노션 저장 값·응답 해석
```

## 폴더 구조

```
app/
  dashboard/          대시보드(카드 목록, 카테고리 칩, 뉴스 가져오기·저장 버튼)
  settings/notion/    노션 연결 설정 화면
  api/news/           뉴스 가져오기(fetch), 번역·요약(translate)
  api/categories/     카테고리 추가
  api/notion/         노션 연결(connect, callback, disconnect)과 저장(save)
lib/
  ai/                 Claude 프롬프트·호출·숫자 검증
  notion/             노션 OAuth·토큰 암호화·저장
  rss.ts, ingest.ts   RSS 수집
db/schema.ts          Drizzle 스키마
drizzle/              마이그레이션
scripts/              DB 점검·예제 데이터·검증 스크립트
```

## 현재 상태

[PRD.md](PRD.md)의 구현 단계에 따라 진행 중입니다.

- **완료:** 로그인, RSS 수집, Claude 번역·요약·분류, 숫자 확인, 대시보드, 카테고리 추가, 노션 연결·저장
- **미구현:** 카테고리 수정·삭제 화면(`/categories`), 다시 분류. 카테고리를 추가해도 이미 저장된 기사는 자동으로 다시 분류되지 않습니다.
- **확인 필요:** 노션 저장은 브라우저에서 연결부터 저장까지 실제로 동작하는지 아직 확인하지 않았습니다.
