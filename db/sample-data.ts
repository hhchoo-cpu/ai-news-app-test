// 개발·화면 확인용 예제 데이터. 전부 가상이다(기업·제품·기관 이름, 숫자, URL 모두).
// 실제 기사가 아니며, 한국어 제목·요약은 Claude 호출 결과가 아니라 사람이 임시로 쓴 값이다.
// 나중에 지울 때는 url이 SAMPLE_URL_PREFIX로 시작하는 행을 기준으로 삼는다.
import type { NewArticle, NewCategory } from "@/db/schema";

export const SAMPLE_URL_PREFIX = "https://example.com/sample/";

export const sampleCategories: NewCategory[] = [
  { name: "모델·연구", description: "새 AI 모델 공개, 벤치마크·성능, 학술 연구와 논문", sortOrder: 1 },
  { name: "기업·투자", description: "AI 기업의 투자 유치, 인수합병, 실적, 조직 소식", sortOrder: 2 },
  { name: "규제·정책", description: "AI 관련 법률·규제, 감독기관 정책, 표준과 컴플라이언스", sortOrder: 3 },
  { name: "제품·서비스", description: "AI 제품 출시, 기능 업데이트, 서비스 가격", sortOrder: 4 },
  { name: "인프라·반도체", description: "AI 반도체, 데이터센터, 클라우드 인프라", sortOrder: 5 },
  { name: "기타", description: "위 카테고리에 해당하지 않는 AI 관련 소식", sortOrder: 6, isFallback: true },
];

// categoryId는 DB가 생성하므로 카테고리 이름으로 참조하고, 저장 시 id로 바꾼다.
export type SampleArticle = Omit<NewArticle, "categoryId"> & { categoryName: string };

export const sampleArticles: SampleArticle[] = [
  {
    categoryName: "모델·연구",
    source: "TechCrunch",
    url: `${SAMPLE_URL_PREFIX}helios-labs-atlas-3`,
    publishedAt: new Date("2026-12-02T15:00:00Z"),
    originalTitle:
      "Helios Labs unveils Atlas-3, a reasoning model that scores 87.4% on a graduate-level math benchmark",
    originalExcerpt:
      "Helios Labs on Tuesday released Atlas-3, a reasoning model it says scored 87.4% on the MathBench-Pro benchmark, up from 71.2% for its predecessor. The model supports a 500,000-token context window and will be available to API customers starting December 15.",
    titleKo: "Helios Labs, 대학원 수준 수학 벤치마크 87.4%를 기록한 추론 모델 'Atlas-3' 공개",
    summaryKo:
      "Helios Labs가 추론 모델 Atlas-3를 공개했다. 회사에 따르면 MathBench-Pro 벤치마크에서 87.4%를 기록해 이전 모델의 71.2%보다 높아졌다. 이 모델은 500,000 토큰 컨텍스트 윈도를 지원하며, 12월 15일부터 API 고객에게 제공된다.",
    numberCheckFlag: false,
  },
  {
    categoryName: "기업·투자",
    source: "TechCrunch",
    url: `${SAMPLE_URL_PREFIX}northwind-ai-series-c`,
    publishedAt: new Date("2026-12-03T13:30:00Z"),
    originalTitle: "Northwind AI raises $320 million Series C at a $4.1 billion valuation",
    originalExcerpt:
      "Northwind AI, a startup building AI agents for customer support, said it raised $320 million in a Series C round led by Granite Ventures, valuing the company at $4.1 billion. The company says annual recurring revenue grew 2.8x year over year to $145 million.",
    titleKo: "Northwind AI, 기업가치 $4.1 billion에 $320 million 규모 시리즈 C 투자 유치",
    summaryKo:
      "고객 지원용 AI 에이전트를 만드는 스타트업 Northwind AI가 Granite Ventures 주도로 $320 million 규모의 시리즈 C 투자를 유치했다. 평가된 기업가치는 $4.1 billion이다. 회사는 연간 반복 매출(ARR)이 전년 대비 2.8배 늘어난 $145 million이라고 밝혔다.",
    numberCheckFlag: false,
  },
  {
    // 의도적 시험 사례: 원문의 "3%"가 요약에서 빠져 있어 numberCheckFlag = true.
    categoryName: "규제·정책",
    source: "The Verge",
    url: `${SAMPLE_URL_PREFIX}meridian-authority-ai-credit-rules`,
    publishedAt: new Date("2026-12-04T09:00:00Z"),
    originalTitle: "Meridian Financial Authority proposes disclosure rules for AI used in credit decisions",
    originalExcerpt:
      "The Meridian Financial Authority on Monday proposed rules requiring lenders to disclose when AI models are used in credit decisions. Firms would have until March 31, 2027 to comply, and violations could carry fines of up to 3% of annual revenue. Public comments are open for 60 days.",
    titleKo: "Meridian 금융당국, 신용 판단에 쓰이는 AI의 공시 규칙 제안",
    summaryKo:
      "Meridian 금융당국이 대출 심사에 AI 모델을 쓰는 경우 이를 공시하도록 하는 규칙을 제안했다. 금융사는 2027년 3월 31일까지 준수해야 하며, 위반 시 연간 매출에 연동한 과징금이 부과될 수 있다. 공개 의견 수렴은 60일간 진행된다.",
    numberCheckFlag: true,
  },
  {
    categoryName: "제품·서비스",
    source: "The Verge",
    url: `${SAMPLE_URL_PREFIX}lumen-9-on-device-notes`,
    publishedAt: new Date("2026-12-05T17:45:00Z"),
    originalTitle: "Lumen's new phone summarizes two-hour voice memos entirely on-device",
    originalExcerpt:
      "Lumen Notes runs a 3-billion-parameter model entirely on the device, summarizing voice memos of up to 2 hours without an internet connection. The feature ships with the Lumen 9, priced at $799, on January 20.",
    titleKo: "Lumen 신형 스마트폰, 2시간 분량 음성 메모를 기기 안에서 요약",
    summaryKo:
      "Lumen Notes는 3-billion-parameter(30억 개 매개변수) 모델을 기기 안에서만 실행해, 인터넷 연결 없이 최대 2시간 분량의 음성 메모를 요약한다. 이 기능은 $799 가격의 Lumen 9과 함께 1월 20일에 출시된다.",
    numberCheckFlag: false,
  },
  {
    categoryName: "인프라·반도체",
    source: "TechCrunch",
    url: `${SAMPLE_URL_PREFIX}voltaic-silicon-v200`,
    publishedAt: new Date("2026-12-07T12:10:00Z"),
    originalTitle: "Voltaic Silicon announces V200 AI accelerator with 192 GB of memory",
    originalExcerpt:
      "Voltaic Silicon said its V200 accelerator carries 192 GB of HBM and delivers 2.1x the inference throughput of the V100 at a 700 W power limit. Volume shipments are expected in the second quarter of 2027.",
    titleKo: "Voltaic Silicon, 192 GB 메모리를 탑재한 AI 가속기 V200 발표",
    summaryKo:
      "Voltaic Silicon은 V200 가속기에 192 GB HBM을 탑재했으며, 700 W 전력 제한에서 V100 대비 2.1배의 추론 처리량을 낸다고 밝혔다. 본격 출하는 2027년 2분기로 예상된다.",
    numberCheckFlag: false,
  },
  {
    // 기타(isFallback) 카테고리용: 다른 5개 카테고리에 들어가지 않는 사례
    categoryName: "기타",
    source: "The Verge",
    url: `${SAMPLE_URL_PREFIX}harbor-research-workplace-ai-survey`,
    publishedAt: new Date("2026-12-06T08:20:00Z"),
    originalTitle: "Survey: 38% of workers now use AI tools every week, up from 24% last year",
    originalExcerpt:
      "Harbor Research surveyed 1,200 companies and found that 38% of employees use AI tools every week, up from 24% a year earlier. The firm said the gap between large and small companies is narrowing.",
    titleKo: "설문 조사: 직원의 38%가 매주 AI 도구 사용, 1년 전 24%에서 증가",
    summaryKo:
      "Harbor Research가 1,200개 기업을 조사한 결과, 직원의 38%가 매주 AI 도구를 사용하는 것으로 나타났다. 1년 전의 24%보다 늘어난 수치다. 이 회사는 대기업과 중소기업 간 격차가 줄어들고 있다고 밝혔다.",
    numberCheckFlag: false,
  },
];
