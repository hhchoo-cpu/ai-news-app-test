# UI 가이드: AI 뉴스 수집기

앱 이름은 **AI 뉴스 수집기**다. 메인 화면(`/`)은 해외 AI 뉴스를 한국어 요약 카드로 보여주는 대시보드다. 이 문서는 대시보드 화면과 디자인 토큰을 정의한다. 기능 요구사항은 `PRD.md`(5장 F2·F5~F7, 7장 R1~R3)를 따른다.

- 범위: 메인 대시보드 + 디자인 토큰. `/categories`, `/settings/notion` 화면은 이 문서의 범위가 아니다.
- 스타일링: Tailwind CSS 4 유틸리티 클래스. 진입점은 `app/globals.css`다.
- 테마: **라이트 전용**. 다크 모드는 이번 범위에서 제외한다.
- 스타일 방향: 깔끔하고 읽기 편한 업무용 톤 위에 **절제된 모던 AI 서비스** 느낌을 더한다. 옅은 녹색 기운의 바탕에 에메랄드→그린 계열을 포인트로 쓰고, 옅은 그라데이션·✦ 표식·카테고리 색 구분으로 개성을 준다. 화려한 효과보다 가독성이 먼저다.

---

## 1. 디자인 원칙

1. **읽기가 먼저다.** 카드 안에서는 한국어 제목 → 요약 → 메타 정보 순으로 시선이 흐르게 한다.
2. **여백으로 구분한다.** 선과 그림자를 늘리기보다 간격과 얇은 테두리로 영역을 나눈다.
3. **색은 의미 있게 쓴다.** 에메랄드(녹색)는 주요 행동(뉴스 가져오기, 선택된 칩, 링크)에 쓴다. 에메랄드·그린·라임·틸·시안·슬레이트는 장식과 **카테고리 구분**에만 쓴다. 흰 글자를 올리는 배경은 AA 대비를 위해 `emerald-700` 이상을 쓴다(`emerald-600`은 흰 글자 대비 약 3.8:1로 부족). 경고 상태(숫자 확인 필요)만 호박색(amber), 오류만 빨강을 쓰며, 이 두 색은 장식·카테고리 구분에 쓰지 않는다.
4. **규제 표기는 항상 보인다.** 원문 제목·링크·출처·"AI 번역·요약" 표기는 접거나 숨기지 않는다(PRD R3). 장식 효과는 이 표기보다 눈에 띄지 않게 한다.
5. **움직임은 조용히.** 호버·shimmer 같은 효과는 짧고 약하게 쓰고, `prefers-reduced-motion`이면 끈다.

---

## 2. 디자인 토큰

Tailwind 기본 팔레트를 그대로 사용한다. 임의 색상값(`#...`)을 컴포넌트에 직접 쓰지 않는다.

### 색상

| 용도 | 클래스 |
|---|---|
| 페이지 배경 | `bg-emerald-50/40` |
| 카드·모달·헤더 배경 | `bg-white` |
| 기본 텍스트 | `text-slate-900` |
| 보조 텍스트(요약 본문) | `text-slate-600` |
| 메타 텍스트(출처·날짜) | `text-slate-500` |
| 테두리 | `border-slate-200` |
| 포인트(주요 버튼·링크) | `bg-emerald-700` / `hover:bg-emerald-800` / `text-emerald-700` |
| 선택된 칩 | `bg-emerald-700 text-white` |
| 포커스 링 | `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600` |
| 경고(숫자 확인 필요) | `bg-amber-50 text-amber-800 ring-1 ring-amber-200` |
| 오류 | `bg-red-50 text-red-700 ring-1 ring-red-200` |
| 히어로 배경 | `bg-gradient-to-br from-emerald-50 via-green-50/60 to-white` + `border border-slate-200` |
| AI 표식(✦ "AI 번역·요약") | `font-medium text-emerald-800` |
| 카드 호버 상단선 | `bg-gradient-to-r from-emerald-500 via-green-500 to-teal-500` |

#### 카테고리 색 (뱃지 `bg-*-50 text-*-700`, 칩 점 `bg-*-500`)

카테고리 목록 순서(`sortOrder`)대로 아래 색을 돌려 쓴다. "기타"(`isFallback`)는 항상 슬레이트다. 5개를 넘으면 처음부터 반복한다.

| 순서 | 색 | 뱃지 | 점 |
|---|---|---|---|
| 1 | emerald | `bg-emerald-50 text-emerald-800` | `bg-emerald-500` |
| 2 | green | `bg-green-50 text-green-800` | `bg-green-500` |
| 3 | lime | `bg-lime-50 text-lime-800` | `bg-lime-500` |
| 4 | teal | `bg-teal-50 text-teal-800` | `bg-teal-500` |
| 5 | cyan | `bg-cyan-50 text-cyan-800` | `bg-cyan-500` |
| 기타 | slate | `bg-slate-100 text-slate-700` | `bg-slate-400` |

색은 장식이다. 카테고리 이름은 항상 텍스트로 함께 표시한다.

본문 텍스트와 배경의 대비는 WCAG AA(4.5:1) 이상을 유지한다. 위 조합 중 `text-slate-500`은 흰 배경 위 12px 이하 글자에 쓰지 않는다.

### 타이포그래피

한글 글꼴은 **Pretendard**(가변, OFL-1.1)를 `pretendard` npm 패키지에서 `next/font/local`로 자체 호스팅한다(외부 CDN 없음). 로딩 전·실패 시를 위해 한글 시스템 글꼴을 뒤에 둔다.

```css
/* app/globals.css */
@theme inline {
  --font-sans: var(--font-pretendard), var(--font-geist-sans), "Apple SD Gothic Neo",
    "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif;
}
```

| 요소 | 클래스 |
|---|---|
| 앱 이름(헤더) | `text-lg font-semibold tracking-tight` |
| 페이지 제목(히어로) | `text-2xl font-bold tracking-tight sm:text-3xl` |
| 카드 한국어 제목 | `text-lg font-semibold leading-snug` |
| 카드 요약 | `text-[15px] leading-relaxed text-slate-600` |
| 원문 제목·메타 | `text-sm text-slate-500` |
| 뱃지·칩 | `text-sm font-medium` (뱃지는 `text-xs`) |

한국어 본문은 줄 간격을 넉넉하게(`leading-relaxed`) 두고, 줄바꿈이 어색하지 않도록 제목·요약에 `break-keep`을 쓴다.

### 간격·모서리·그림자

| 항목 | 값 |
|---|---|
| 콘텐츠 최대 너비 | `max-w-6xl mx-auto` |
| 페이지 좌우 여백 | `px-4 sm:px-6` |
| 섹션 간격 | `space-y-6` |
| 카드 내부 여백 | `p-5` |
| 카드 간격 | `gap-4` (모바일) / `gap-5` (`lg` 이상) |
| 카드 모서리 | `rounded-xl` |
| 버튼·칩 모서리 | 버튼 `rounded-lg`, 칩 `rounded-full` |
| 카드 그림자 | 기본 `shadow-sm`, 호버 `hover:shadow-md` |

---

## 3. 대시보드 레이아웃 (`/`)

위에서 아래로 다음 순서로 쌓는다.

```
┌──────────────────────────────────────────────────────────┐
│ 헤더: AI 뉴스 수집기                          [사용자 메뉴] │
├──────────────────────────────────────────────────────────┤
│ 페이지 제목 · 설명                      [뉴스 가져오기]      │
│                                                          │
│ 카테고리: (전체) (모델·연구) (기업·투자) … (기타) (+ 추가)    │
│                                                          │
│ ┌────────┐ ┌────────┐ ┌────────┐                         │
│ │ 뉴스   │ │ 뉴스   │ │ 뉴스   │                         │
│ │ 카드   │ │ 카드   │ │ 카드   │                         │
│ └────────┘ └────────┘ └────────┘                         │
└──────────────────────────────────────────────────────────┘
```

### 3.1 헤더

- 높이 `h-16`, 반투명 흰 배경(`bg-white/80 backdrop-blur`), 하단 `border-b border-slate-200`. 스크롤해도 보이도록 `sticky top-0 z-10`을 쓴다.
- 왼쪽에 ✦ 로고 마크(에메랄드→그린 그라데이션 `rounded-lg` 사각형 안의 흰 ✦)와 앱 이름 **AI 뉴스 수집기**, 오른쪽에 Clerk `UserButton`을 둔다.
- 기존 `app/layout.tsx`의 헤더(로그인·가입 버튼, `dark:` 클래스)는 이 구성에 맞춰 정리한다.

```tsx
<header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
  <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
    <span className="text-lg font-semibold tracking-tight text-slate-900">
      AI 뉴스 수집기
    </span>
    {/* Clerk UserButton */}
  </div>
</header>
```

### 3.2 페이지 제목 줄 (히어로)

- 제목 줄은 히어로 영역이다: `relative overflow-hidden rounded-2xl` + 히어로 배경 그라데이션, 안쪽 여백 `p-6 sm:p-8`. 오른쪽 위에 흐린 장식 원(`bg-emerald-200/40 blur-3xl`, `aria-hidden`)을 둘 수 있다.
- 제목 아래에 **통계 칩**을 둔다: "수집된 기사 N건", "최근 발행 YYYY-MM-DD". 값은 DB에서 센 실제 값만 쓰며 추정·가공하지 않는다. 기사가 없으면 "수집된 기사 0건"만 표시한다.
- 왼쪽: 제목 "AI 뉴스"와 한 줄 설명(예: "해외 AI 뉴스를 한국어로 번역·요약한 목록입니다").
- 오른쪽: **[뉴스 가져오기]** 주요 버튼(`bg-emerald-700 text-white`). 좁은 화면에서는 제목 아래로 내려 전체 너비로 쓴다.
- 가져오는 중에는 버튼을 비활성화하고 스피너와 "가져오는 중…"을 표시한다.
- 완료 후 결과를 한 줄로 알린다: "신규 N건, 실패 M건"(PRD F2). 실패가 있으면 오류 톤으로 표시하고 다시 시도할 수 있게 한다. N, M은 서버가 돌려준 실제 건수만 표시한다.

### 3.3 카테고리 줄

뉴스 카드 목록 **바로 위**에 카테고리를 한 줄로 표시하고, **맨 끝에 카테고리 추가 버튼**을 둔다.

- 순서: `전체` → 등록된 카테고리(`sortOrder` 순, "기타"는 마지막) → `+ 카테고리 추가`.
- 칩이 한 줄을 넘으면 줄바꿈(`flex-wrap`)한다. 가로 스크롤은 쓰지 않는다.
- 선택된 칩은 하나뿐이며 `aria-pressed="true"`를 단다. 필터는 서버 쿼리로 처리한다(PRD F5).

| 상태 | 클래스 |
|---|---|
| 기본 칩 | `rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-emerald-50` |
| 선택된 칩 | `rounded-full border border-emerald-700 bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white` |
| 추가 버튼 | `rounded-full border border-dashed border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-600 hover:border-emerald-700 hover:text-emerald-700` |

추가 버튼은 칩과 구별되도록 점선 테두리로 그린다.

```tsx
<div className="flex flex-wrap items-center gap-2">
  <button aria-pressed="true" className="…선택된 칩…">전체</button>
  <button aria-pressed="false" className="…기본 칩…">모델·연구</button>
  {/* … */}
  <button type="button" className="…추가 버튼…">+ 카테고리 추가</button>
</div>
```

#### 카테고리 추가 동작

1. **+ 카테고리 추가**를 누르면 작은 모달이 열린다(`max-w-md`, `rounded-xl`, 뒤 배경 `bg-slate-900/40`).
2. 입력 필드는 **이름**(필수)과 **설명**(선택, 분류 기준 설명)이다(PRD F6). 설명은 Claude 분류 기준으로 쓰이므로 안내 문구를 붙인다.
3. 이름이 이미 있으면 필드 아래에 오류 문구를 보여준다(이름 중복 불허).
4. **[추가]**(주요 버튼)와 **[취소]**(보조 버튼)를 오른쪽 아래에 둔다. 저장되면 모달을 닫고 칩 목록 끝(기타 앞)에 새 칩이 나타난다.
5. `Esc` 키와 배경 클릭으로 닫을 수 있다. 열릴 때 이름 필드에 포커스를 두고, 닫으면 추가 버튼으로 포커스를 돌려준다.

수정·삭제·다시 분류는 `/categories` 화면의 몫이며 이 문서에서 다루지 않는다.

### 3.3.1 키워드 검색

검색창은 **카테고리 줄의 오른쪽 끝**에 둔다.

- 배치: `lg`(1024px) 이상에서는 칩 줄 오른쪽 끝에 고정 너비(`w-80`)로 두고, 칩이 많으면 칩만 왼쪽 영역에서 줄바꿈한다. 그보다 좁으면 칩 아래에 전체 너비로 내린다.
- 구성: 테두리 하나(`rounded-lg border-slate-300`, 높이 40px) 안에 입력창(`type="search"`, 최대 100자, 안내 문구 "뉴스 검색") + 검색 중일 때만 **×**(검색 해제, `aria-label="검색 해제"`) + 오른쪽 끝 **[검색]** 주요 버튼(`bg-emerald-700 text-white`)을 붙인다. 버튼은 상자 높이를 채워 터치 대상 40px을 지킨다. 브라우저 기본 지우기 버튼은 숨긴다.
- [검색] 버튼 또는 `Enter`로 검색한다. 빈 검색어로 제출하면 검색을 해제한다.
- 대상: 한국어 제목·한국어 요약·원문 제목. 대소문자를 무시한 부분 일치이며, 띄어쓰기로 나눈 단어가 **모두** 들어 있는 기사만 보인다.
- 선택한 카테고리 안에서 찾는다. 검색 중에 칩을 바꿔도 검색어는 유지되고 1페이지부터 보여준다.
- 목록 위 문구는 "‘검색어’ 검색 결과 · 총 N건 · 현재/전체 페이지"다. 결과가 없으면 "‘검색어’에 해당하는 뉴스가 없습니다" + [검색 해제].

### 3.4 뉴스 카드 목록

- 그리드: `grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5`.
- 정렬: 발행일 최신순(PRD F5).
- 카드의 높이는 내용에 맞추되, 같은 줄의 카드는 하단 버튼 줄이 맞도록 `flex flex-col`과 `mt-auto`를 쓴다.
- **페이지 나누기:** 한 페이지에 카드 9개(`PAGE_SIZE`)씩 보여주고(3열에서 3×3), 목록 아래에 페이지 이동을 둔다. 모든 카드는 같은 크기다.
- **"최신" 뱃지:** 목록에서 가장 최신인 기사, 즉 1페이지의 첫 카드에만 "최신" 뱃지를 단다. 크기는 다른 카드와 같다.
- **페이지 이동:** `처음` `이전` · 페이지 번호 · `다음` `끝` (칩과 같은 pill 모양, `min-h-10`). 현재 페이지는 선택된 칩 색(`bg-emerald-700 text-white`)에 `aria-current="page"`를 단다. 페이지가 1개뿐이면 이동 UI를 숨긴다.
  - 번호는 **항상 첫 페이지와 마지막 페이지**를 보이고, 현재 페이지 **앞뒤 2쪽씩**을 보인다. 예) 100쪽 중 50쪽: `[처음][이전] 1 … 48 49 [50] 51 52 … 100 [다음][끝]`
  - 보이는 번호끼리 이어지지 않으면(한 쪽만 건너뛰어도) 그 자리에 `…`를 둔다. 현재 페이지 주변이 첫·마지막 페이지와 이어지면 그 쪽의 `…`는 없앤다. 예) 3쪽: `1 2 [3] 4 5 … 100`
  - 첫 페이지에서는 `처음`·`이전`, 마지막 페이지에서는 `다음`·`끝`을 비활성으로 보인다.
- **주소와 필터:** 페이지는 `?page=<n>`(1페이지는 생략)으로 표현하고 `?category=<id>`, 검색어 `?q=<검색어>`와 함께 쓴다. 카테고리 칩을 누르면 항상 1페이지부터 보여준다. 범위를 넘는 페이지는 마지막 페이지로 맞춘다.
- 목록 위 문구는 "총 N건 · 현재/전체 페이지"다. N은 필터 조건에 맞는 전체 건수이며 DB에서 센 값이다.

---

## 4. 뉴스 카드

PRD F7과 R3에 따라 아래 요소를 모두 표시한다. 위에서 아래 순서로 배치한다.

| 순서 | 요소 | 비고 |
|---|---|---|
| 1 | 카테고리 뱃지 + (해당 시) "숫자 확인 필요" 뱃지 | 한 줄, 왼쪽 정렬 |
| 2 | 한국어 제목 | 최대 3줄(`line-clamp-3`) |
| 3 | 한국어 요약 | 3문장 이내. 잘라내지 않고 전부 표시 |
| 4 | 원문 제목 + 원문 링크 | 새 탭(`target="_blank" rel="noopener noreferrer"`) |
| 5 | 출처 · 발행일 · ✦ "AI 번역·요약" 표기 | 메타 줄. ✦는 장식 아이콘(`aria-hidden`)이고 텍스트 표기는 그대로 둔다 |
| 6 | **[뉴스 저장]** 버튼 | 노션 데이터베이스에 저장. 저장 중 "저장 중…"(스피너), 저장 후 "✓ 저장됨"으로 바뀌고 비활성화. 번역 전·실패 카드는 "번역 후 저장 가능"(비활성). 실패하면 버튼 아래 오류 문구, 연결 문제면 "노션 연결 설정"(`/settings/notion`) 링크를 함께 보인다 |

요약은 잘라내지 않는다. 숫자가 포함된 문장이 가려지면 숫자 정확성 요건에 어긋난다.

### 구조 예시

```tsx
<article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
  <div className="flex flex-wrap items-center gap-2">
    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
      모델·연구
    </span>
    {/* numberCheckFlag가 true일 때만 */}
    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
      숫자 확인 필요
    </span>
  </div>

  <h2 className="mt-3 break-keep text-lg font-semibold leading-snug text-slate-900 line-clamp-3">
    {titleKo}
  </h2>
  <p className="mt-2 break-keep text-[15px] leading-relaxed text-slate-600">
    {summaryKo}
  </p>

  <div className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500">
    <a href={url} target="_blank" rel="noopener noreferrer"
       className="line-clamp-2 text-emerald-700 hover:underline">
      {originalTitle}
    </a>
    <p className="mt-1">TechCrunch · 2026-12-07 · AI 번역·요약</p>
  </div>

  <div className="mt-auto pt-4">
    <button type="button"
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500">
      뉴스 저장
    </button>
  </div>
</article>
```

### 카드 효과

- 호버: `-translate-y-0.5`로 살짝 떠오르고 `shadow-md`, 카드 맨 위에 2px 그라데이션 선이 나타난다. 터치 기기에서는 효과가 없어도 된다.
- 카테고리 뱃지는 위 "카테고리 색"을 따른다.
- 모든 효과는 `motion-reduce:`로 끌 수 있어야 한다.

### 표기 규칙

- 숫자(금액·퍼센트·날짜·수량)는 서버에서 받은 문자열을 그대로 표시한다. UI에서 포맷을 바꾸거나 반올림하지 않는다.
- 발행일은 `YYYY-MM-DD` 형식으로 표시한다.
- "숫자 확인 필요" 뱃지는 `numberCheckFlag`가 true인 카드에만 표시하며, 원문 링크로 직접 확인하도록 유도한다.
- "AI 번역·요약" 표기는 번역된 모든 카드에 항상 표시한다. 아직 번역 전인 카드(`titleKo`가 NULL)는 영어 원문 제목·RSS 발췌문을 그대로 보여주고, "번역 대기" 뱃지(슬레이트)와 "번역 전 · 원문 발췌" 표기를 쓴다. 번역되지 않은 내용에 "AI 번역·요약"을 붙이지 않는다.

---

## 5. 상태 화면

| 상태 | 표시 |
|---|---|
| 처음 로딩 | 히어로·칩 줄·카드 모양 스켈레톤(`bg-slate-200` + shimmer) 6개. shimmer는 `prefers-reduced-motion`이면 멈춘다 |
| 가져오는 중 | 가져오기 버튼 비활성화 + 스피너. 기존 카드는 그대로 둔다 |
| 기사 없음(수집 전) | 중앙 안내 "아직 가져온 뉴스가 없습니다" + [뉴스 가져오기] 버튼 |
| 선택한 카테고리에 기사 없음 | "이 카테고리에 해당하는 뉴스가 없습니다" |
| 검색 결과 없음 | "‘검색어’에 해당하는 뉴스가 없습니다" + [검색 해제](카테고리는 유지) |
| 가져오기 일부 실패 | 카드 목록 위 오류 톤 배너: "신규 N건, 실패 M건" + [실패 건 다시 시도] |
| 소스 하나가 실패 | 소스별로 분리해 오류를 표시한다(PRD 10장) |

---

## 6. 반응형·접근성

- 기준 화면: 모바일 우선. 카드는 `<640px` 1열, `md`(768px) 2열, `lg`(1024px) 3열.
- 모든 버튼과 링크는 키보드로 접근할 수 있고 포커스 링이 보여야 한다.
- 터치 대상은 최소 높이 40px 이상(`py-2` 이상)으로 한다.
- 색만으로 상태를 구분하지 않는다. "숫자 확인 필요"는 색과 함께 텍스트로 표시한다.
- 모달은 `role="dialog"`, `aria-modal="true"`, 제목 연결(`aria-labelledby`)을 갖는다.
- 문서 언어는 `lang="ko"`로 설정한다(현재 `app/layout.tsx`는 `en`이므로 구현 시 변경한다).

---

## 7. 현재 코드와의 차이 (구현 시 정리할 항목)

| 위치 | 현재 | 변경 |
|---|---|---|
| `app/layout.tsx` | `title: "Create Next App"`, `lang="en"` | 제목 "AI 뉴스 수집기", `lang="ko"` |
| `app/layout.tsx` | 헤더에 `dark:` 클래스 | 라이트 전용 헤더(3.1)로 교체 |
| `app/globals.css` | `prefers-color-scheme: dark` 블록, `body`에 Arial | 다크 블록 제거, `--font-sans` 한글 스택 적용 |

> 위 표의 항목과 2~5장의 "절제된 모던" 요소(히어로, 최신 뱃지, 카테고리 색, ✦ 표식, shimmer, Pretendard)는 모두 구현되었다.
