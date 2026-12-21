import type { Category } from "@/lib/domain";

/** Landing page copy. English is the default; Korean is served at /ko. */

export type Locale = "en" | "ko";

type ServiceRow = { category: Category; title: string; line: string };
type AgentRow = { code: string; name: string; does: string; line: string };
type Offer = { name: string; price: string; unit: string };

export type Dictionary = {
  nav: { services: string; route: string; prices: string; cta: string; otherLocale: string; otherLocaleHref: string; mode: string; skip: string };
  hero: { title: string; lead: string; primary: string; secondary: string };
  services: { title: string; unit: string; rows: ServiceRow[] };
  route: { title: string; lead: string; agents: AgentRow[] };
  prices: { title: string; offers: Offer[] };
  request: {
    title: string;
    lead: string;
    fields: {
      message: string; messagePlaceholder: string; language: string; category: string; categoryAuto: string;
      date: string; time: string; party: string; budget: string; currency: string; location: string; locationPlaceholder: string;
      plan: string; planTask: string; planWeek: string; planMonth: string;
      name: string; channel: string; handle: Record<"WHATSAPP" | "INSTAGRAM" | "EMAIL", string>;
      handlePlaceholder: Record<"WHATSAPP" | "INSTAGRAM" | "EMAIL", string>; optional: string; required: string;
    };
    submit: string; submitting: string;
    slip: { title: string; service: string; agents: string; tickets: string; priority: string; normal: string; urgent: string; fee: string; note: string; empty: string };
    errors: { generic: string; network: string; rate: string; fields: Record<string, string> };
    done: { title: string; line: string; track: string; another: string };
  };
  footer: { statement: string; admin: string; legal: string };
};

const en: Dictionary = {
  nav: { services: "Services", route: "How it works", prices: "Prices", cta: "Start a request", otherLocale: "한국어", otherLocaleHref: "/ko", mode: "Switch between light and dark", skip: "Skip to content" },
  hero: {
    title: "Your personal Korean AI desk",
    lead: "From Korean phone reservations to executive business support, handled for you.",
    primary: "Start a request",
    secondary: "See the prices",
  },
  services: {
    title: "Five things we do in Korean",
    unit: "a task",
    rows: [
      { category: "DINING", title: "Restaurant and hot-place calls", line: "We phone the places that only take bookings in Korean." },
      { category: "MEDICAL_BEAUTY", title: "Clinic and beauty bookings", line: "Dermatology, dental, hair and spa, with your questions asked for you." },
      { category: "BUSINESS", title: "Interpreters and meetings", line: "An interpreter sourced, briefed and confirmed for your meeting." },
      { category: "SHOPPING", title: "Shopping and delivery", line: "Korean-only shops ordered from and delivered to your hotel." },
      { category: "EMERGENCY", title: "Urgent local help", line: "Lost items, lockouts and missed trains, called in right away." },
    ],
  },
  route: {
    title: "One request, four agents and a person",
    lead: "A person approves every call and every payment before it happens.",
    agents: [
      { code: "DUET", name: "Claude Duet", does: "Plans and prices", line: "Writes the quote and checks the result." },
      { code: "GROK", name: "Grok Bot", does: "Researches", line: "Compares venues, routes and prices in parallel." },
      { code: "MUSE", name: "Meta Muse", does: "Sources and replies", line: "Finds partners and answers your DM." },
      { code: "PICKLE", name: "Desk operator", does: "Makes the call", line: "A person phones and books in Korean." },
      { code: "DOTS", name: "ChatGPT Dots", does: "Keeps watch", line: "Reminds you through your whole stay." },
    ],
  },
  prices: {
    title: "Pay by the task or by the stay",
    offers: [
      { name: "Pay per task", price: "$9", unit: "and up, for one booking, call or purchase" },
      { name: "VIP Stay Pass, one week", price: "$149", unit: "for every request in seven days" },
      { name: "VIP Stay Pass, one month", price: "$399", unit: "for every request in thirty days" },
    ],
  },
  request: {
    title: "Tell us what you need",
    lead: "Write in English, Japanese or Chinese. The slip shows how we will route it.",
    fields: {
      message: "Your request", messagePlaceholder: "Dinner for 4 in Gangnam on Saturday at 19:00, private room if possible",
      language: "Language you wrote in", category: "Service", categoryAuto: "Let the desk decide",
      date: "Date", time: "Time", party: "People", budget: "Budget", currency: "Currency", location: "Area", locationPlaceholder: "Gangnam, Seoul",
      plan: "How you pay", planTask: "Per task", planWeek: "Pass, 1 week", planMonth: "Pass, 1 month",
      name: "Your name", channel: "Reach me on",
      handle: { WHATSAPP: "WhatsApp number", INSTAGRAM: "Instagram handle", EMAIL: "Email address" },
      handlePlaceholder: { WHATSAPP: "+1 415 555 0100", INSTAGRAM: "@yourname", EMAIL: "name@example.com" },
      optional: "optional", required: "required",
    },
    submit: "Send my request", submitting: "Sending",
    slip: { title: "Your request slip", service: "Service", agents: "Agents", tickets: "Work tickets", priority: "Priority", normal: "Standard", urgent: "Urgent", fee: "Fee if you go ahead", note: "Your plan is free. You pay this only if you ask us to act. Venue and product costs are billed at cost.", empty: "Start typing and the desk routes it here." },
    errors: {
      generic: "Please check the marked fields.",
      network: "That did not go through. Check your connection and try again.",
      rate: "Too many requests from this connection. Please try again in a few minutes.",
      fields: {},
    },
    done: { title: "We have your request", line: "We are preparing your free plan. Nothing to pay now. Keep this reference to follow along.", track: "Open my request page", another: "Send another request" },
  },
  footer: { statement: "Tell us once. We make the calls.", admin: "Operator sign in", legal: "© 2026 K-Concierge AI, Seoul." },
};

const ko: Dictionary = {
  nav: { services: "서비스", route: "작동 방식", prices: "요금", cta: "요청 시작하기", otherLocale: "English", otherLocaleHref: "/", mode: "라이트 모드와 다크 모드 전환", skip: "본문으로 건너뛰기" },
  hero: {
    title: "나만의 한국 AI 데스크",
    lead: "한국어 전화 예약부터 임원급 비즈니스 지원까지 대신 처리해 드립니다.",
    primary: "요청 시작하기",
    secondary: "요금 보기",
  },
  services: {
    title: "한국어로 대신하는 다섯 가지",
    unit: "건당",
    rows: [
      { category: "DINING", title: "식당·핫플 전화 예약", line: "한국어 전화로만 예약받는 곳에 직접 전화합니다." },
      { category: "MEDICAL_BEAUTY", title: "병원·뷰티 예약", line: "피부과, 치과, 헤어, 스파 예약과 사전 문의를 대신합니다." },
      { category: "BUSINESS", title: "비즈니스 통역·미팅 세팅", line: "미팅에 맞는 통역사를 찾아 브리핑하고 확정합니다." },
      { category: "SHOPPING", title: "쇼핑·배송 대행", line: "한국어 전용 쇼핑몰에서 주문해 호텔로 보내 드립니다." },
      { category: "EMERGENCY", title: "긴급 로컬 트러블슈팅", line: "분실, 잠김, 놓친 기차를 바로 전화로 해결합니다." },
    ],
  },
  route: {
    title: "요청 하나, 에이전트 넷과 사람 하나",
    lead: "모든 전화와 결제는 실행 전에 사람이 승인합니다.",
    agents: [
      { code: "DUET", name: "클로드 듀엣", does: "기획과 견적", line: "견적을 쓰고 결과를 검수합니다." },
      { code: "GROK", name: "그록봇", does: "리서치", line: "장소, 교통편, 가격을 동시에 비교합니다." },
      { code: "MUSE", name: "메타 뮤즈", does: "소싱과 답장", line: "제휴처를 찾고 DM에 답합니다." },
      { code: "PICKLE", name: "데스크 운영자", does: "전화 실행", line: "사람이 한국어로 전화하고 예약합니다." },
      { code: "DOTS", name: "챗GPT 닷", does: "일정 관리", line: "체류 기간 내내 일정을 챙깁니다." },
    ],
  },
  prices: {
    title: "건당 결제 또는 체류 패스",
    offers: [
      { name: "건당 결제", price: "$9", unit: "부터, 예약·전화·구매 1건" },
      { name: "VIP 스테이 패스 1주", price: "$149", unit: "7일간 모든 요청" },
      { name: "VIP 스테이 패스 1개월", price: "$399", unit: "30일간 모든 요청" },
    ],
  },
  request: {
    title: "필요한 일을 알려 주세요",
    lead: "영어, 일본어, 중국어로 쓰셔도 됩니다. 접수 전표가 처리 경로를 보여 줍니다.",
    fields: {
      message: "요청 내용", messagePlaceholder: "토요일 19시 강남에서 4명 저녁 식사, 가능하면 룸으로",
      language: "작성한 언어", category: "서비스", categoryAuto: "데스크가 분류",
      date: "날짜", time: "시간", party: "인원", budget: "예산", currency: "통화", location: "지역", locationPlaceholder: "서울 강남",
      plan: "결제 방식", planTask: "건당", planWeek: "패스 1주", planMonth: "패스 1개월",
      name: "이름", channel: "연락 방법",
      handle: { WHATSAPP: "WhatsApp 번호", INSTAGRAM: "인스타그램 아이디", EMAIL: "이메일 주소" },
      handlePlaceholder: { WHATSAPP: "+82 10 1234 5678", INSTAGRAM: "@yourname", EMAIL: "name@example.com" },
      optional: "선택", required: "필수",
    },
    submit: "요청 보내기", submitting: "보내는 중",
    slip: { title: "접수 전표", service: "서비스", agents: "담당 에이전트", tickets: "작업 티켓", priority: "우선순위", normal: "일반", urgent: "긴급", fee: "진행 시 수수료", note: "플랜은 무료입니다. 실행을 맡길 때만 이 수수료를 냅니다. 업체·상품 비용은 실비로 별도입니다.", empty: "입력을 시작하면 처리 경로가 여기에 표시됩니다." },
    errors: {
      generic: "표시된 항목을 확인해 주세요.",
      network: "전송되지 않았습니다. 연결을 확인하고 다시 시도해 주세요.",
      rate: "요청이 너무 많습니다. 몇 분 뒤에 다시 시도해 주세요.",
      fields: {
        customerName: "이름을 입력해 주세요.",
        contactHandle: "연락처 형식을 확인해 주세요.",
        message: "요청 내용을 한두 문장으로 적어 주세요.",
        serviceDate: "날짜를 확인해 주세요.",
        serviceTime: "시간을 확인해 주세요.",
        partySize: "인원은 1명 이상이어야 합니다.",
        budgetAmount: "예산은 숫자로 입력해 주세요.",
      },
    },
    done: { title: "요청이 접수되었습니다", line: "무료 플랜을 준비하고 있습니다. 지금 결제할 것은 없습니다. 접수 번호로 진행 상황을 확인하세요.", track: "내 요청 페이지 열기", another: "다른 요청 보내기" },
  },
  footer: { statement: "한 번만 말씀하세요. 전화는 저희가 합니다.", admin: "운영자 로그인", legal: "© 2026 K-Concierge AI, 서울." },
};

export const dictionaries: Record<Locale, Dictionary> = { en, ko };
