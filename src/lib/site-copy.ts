import type { Locale } from "@/lib/i18n";

/** Copy for the marketing site. Kept apart from the request app's dictionary. */
export type SiteCopy = {
  nav: { services: string; how: string; pricing: string; faq: string; cta: string; otherLocale: string; otherLocaleHref: string; mode: string; home: string; request: string };
  pilot: { heroLead: string; pricingNote: string; faq: { q: string; a: string }[] };
  hero: { title: [string, string]; lead: string; primary: string; secondary: string; scroll: string; chips: string[] };
  demo: {
    title: string; lead: string; points: { title: string; body: string }[];
    phone: { header: string; status: string; user: string; steps: string[]; calling: string; doneTitle: string; doneRows: [string, string][]; reply: string };
  };
  services: { title: string; lead: string; items: { title: string; body: string; example: string }[] };
  agents: { title: string; lead: string; items: { name: string; role: string; body: string }[]; approval: string; safety: { title: string; body: string }[] };
  pricing: { title: string; lead: string; plans: { name: string; price: string; unit: string; body: string; cta: string; featured?: boolean }[]; note: string };
  faq: { title: string; items: { q: string; a: string }[] };
  cta: { title: [string, string]; button: string };
  quick: {
    message: string; messagePlaceholder: string; name: string; channel: string;
    handle: Record<"EMAIL" | "WHATSAPP" | "INSTAGRAM", string>; handlePlaceholder: Record<"EMAIL" | "WHATSAPP" | "INSTAGRAM", string>;
    submit: string; sending: string; more: string; note: string;
    errors: { fields: string; generic: string; network: string; rate: string };
    done: { title: string; line: string; track: string };
  };
  footer: { rights: string; operator: string; install: string };
};

const en: SiteCopy = {
  nav: { services: "Services", how: "How it works", pricing: "Pricing", faq: "FAQ", cta: "Start a request", otherLocale: "한국어", otherLocaleHref: "/ko", mode: "Switch between light and dark", home: "/", request: "/request" },
  pilot: {
    heroLead: "Tell us what you want to eat. We find the place and make the Korean phone call. Free during our pilot, restaurants only.",
    pricingNote: "Free pilot: every fee below is waived for now, and we take restaurant requests only.",
    faq: [
      { q: "What can I ask for right now?", a: "Restaurant recommendations and reservations in Korea. During the pilot we do not take clinic, shopping or other requests." },
      { q: "How much does it cost?", a: "Nothing during the pilot. The research, the plan and the booking call are free. You pay the restaurant directly for what you order." },
      { q: "Which languages can I write in?", a: "English, Japanese, Chinese or Korean. The desk works with venues in Korean." },
      { q: "Who makes the reservation?", a: "A person at our desk. AI does the research and writes your plan; the call or the online booking is made by a person." },
      { q: "How do I hear back?", a: "By email, and on a private link that shows the status of your request." },
      { q: "Can you guarantee a table?", a: "No. Popular places fill up. We tell you what the venue said and offer the next best option if your first choice is full." },
    ],
  },
  hero: {
    title: ["Your personal", "Korean AI desk"],
    lead: "From Korean phone reservations to executive business support. Your first plan is free.",
    primary: "Start a request",
    secondary: "See how it works",
    scroll: "Scroll to learn more",
    chips: [
      "Table for 4 in Gangnam, Friday 7pm",
      "皮膚科を予約したいです",
      "帮我叫一辆去仁川机场的车",
      "Korean–English interpreter, 2 hours",
      "I lost my wallet in a taxi",
      "明洞の美容室、明日の午後",
      "Send these snacks to my hotel",
      "江南的高级韩餐厅，两位",
    ],
  },
  demo: {
    title: "Ask in your language. We handle it in Korean.",
    lead: "Many Korean restaurants, clinics and salons only take bookings by phone, in Korean. Write what you need and the desk makes the call.",
    points: [
      { title: "Write it once", body: "English, Japanese or Chinese. No app to learn, no Korean needed." },
      { title: "Get a free plan first", body: "We research your options and send a plan. No card, no charge." },
      { title: "Follow every step", body: "A private link shows what is happening and what was confirmed." },
    ],
    phone: {
      header: "K-Concierge desk",
      status: "Example request",
      user: "Dinner for 4 in Gangnam this Friday, 7pm. A private room if possible.",
      steps: ["Reading your request", "Comparing 3 restaurants", "Operator approved the call"],
      calling: "Calling the restaurant in Korean",
      doneTitle: "Reservation confirmed",
      doneRows: [["When", "Fri 19:00"], ["Party", "4, private room"], ["Name", "J. CARTER"]],
      reply: "Your table is booked. The address in Korean is ready for your taxi driver.",
    },
  },
  services: {
    title: "What the desk takes care of",
    lead: "Five kinds of help, one place to ask.",
    items: [
      { title: "Restaurants and hot places", body: "Phone reservations at places that do not take online bookings.", example: "A counter seat for omakase in Cheongdam" },
      { title: "Clinics and beauty", body: "Dermatology, dental, hair and spa appointments with the details checked.", example: "Skin clinic near my hotel, English spoken" },
      { title: "Business support", body: "Interpreters, meeting rooms and the logistics around a business day.", example: "Interpreter for a contract meeting" },
      { title: "Shopping and delivery", body: "Ordering from Korean sites and getting it to your hotel in time.", example: "K-beauty order delivered before I fly" },
      { title: "Urgent local help", body: "Lost items, a sudden clinic visit, a taxi that will not come.", example: "I left my phone in a taxi" },
    ],
  },
  agents: {
    title: "Four AI agents. One person who makes the call.",
    lead: "The agents research, plan and keep watch. A person at our desk makes every call, booking and payment.",
    items: [
      { name: "Duet", role: "Plan and quote", body: "Reads your request, prepares the itinerary and the quote, and checks the result at the end." },
      { name: "Scout", role: "Research", body: "Compares venues, prices and transport options in parallel." },
      { name: "Muse", role: "Social and sourcing", body: "Answers Instagram and Threads messages and finds partner options." },
      { name: "Desk operator", role: "Local execution", body: "A person who phones the venue in Korean and makes the booking for you." },
      { name: "Dots", role: "Stay monitor", body: "Sends reminders and watches for changes until you leave." },
    ],
    approval: "Operator approval",
    safety: [
      { title: "A person makes the call", body: "Calls, bookings and purchases are done by our operator, never by a bot." },
      { title: "A quote before you pay", body: "You see the desk fee first. Work starts after payment." },
      { title: "Every step on one page", body: "Your private link shows the status, the fee and the final briefing." },
    ],
  },
  pricing: {
    title: "Free to start",
    lead: "See what we found before you decide. Pay only when you want us to act.",
    plans: [
      { name: "Free plan", price: "$0", unit: "no card needed", body: "We research your request and send options, a plan and a fixed fee.", cta: "Start free", featured: true },
      { name: "Pay per task", price: "$9", unit: "from, per task", body: "Say go and we make the call or the booking for you.", cta: "Start free" },
      { name: "VIP Stay Pass", price: "$149", unit: "per week", body: "The desk on call for your stay. $399 for a month.", cta: "Ask about the pass" },
    ],
    note: "Desk fees only. Meals, treatments, interpreters and goods are paid to the provider.",
  },
  faq: {
    title: "Questions",
    items: [
      { q: "Which languages can I write in?", a: "English, Japanese, Chinese or Korean. The desk works with venues in Korean." },
      { q: "When do I pay?", a: "Only if you want us to act. The research and the plan are free. You pay the desk fee when you ask us to make the call or the booking." },
      { q: "Do the AI agents act on their own?", a: "No. Research and planning run automatically, but a person at our desk makes every call, booking and purchase." },
      { q: "How do I hear back?", a: "By WhatsApp, Instagram DM or email, whichever you choose. You also get a private link that shows the status." },
      { q: "Do I need to install an app?", a: "No. It works in your browser, and you can add it to your home screen if you like." },
    ],
  },
  cta: { title: ["Tell us what you need", "in Korea."], button: "Start a request" },
  quick: {
    message: "What do you need?",
    messagePlaceholder: "Dinner for 4 in Gangnam this Friday at 7pm, private room if possible.",
    name: "Your name",
    channel: "Reach me on",
    handle: { EMAIL: "Email address", WHATSAPP: "WhatsApp number", INSTAGRAM: "Instagram handle" },
    handlePlaceholder: { EMAIL: "you@example.com", WHATSAPP: "+1 415 555 0100", INSTAGRAM: "@yourname" },
    submit: "Send my request",
    sending: "Sending",
    more: "Add dates, budget or a Stay Pass",
    note: "Free to send. We reply with a plan and a fixed fee, and you pay only if you ask us to act.",
    errors: {
      fields: "Please check the highlighted fields.",
      generic: "We could not send your request. Please try again.",
      network: "No connection. Check your network and try again.",
      rate: "Too many requests from this network. Please try again in a few minutes.",
    },
    done: { title: "We have your request", line: "We are preparing your free plan. Keep this reference to follow along.", track: "Open my request page" },
  },
  footer: { rights: "K-Concierge AI", operator: "Operator sign in", install: "Works in your browser. No install needed." },
};

const ko: SiteCopy = {
  nav: { services: "서비스", how: "작동 방식", pricing: "요금", faq: "자주 묻는 질문", cta: "요청 시작하기", otherLocale: "English", otherLocaleHref: "/", mode: "라이트/다크 전환", home: "/ko", request: "/ko/request" },
  pilot: {
    heroLead: "조건만 알려 주세요. 맞는 식당을 찾아 비교하고, 원하시면 전화 예약까지 대신합니다. 시범 운영 기간에는 무료이며 식당 요청만 받습니다.",
    pricingNote: "시범 운영 중: 아래 수수료는 지금 모두 면제이며, 식당 요청만 받습니다.",
    faq: [
      { q: "지금 무엇을 요청할 수 있나요?", a: "한국 내 식당 추천과 예약입니다. 시범 기간에는 병원, 쇼핑 등 다른 요청은 받지 않습니다." },
      { q: "비용이 얼마인가요?", a: "시범 기간에는 무료입니다. 조사, 플랜, 예약 전화 모두 비용이 없습니다. 식당에서 드신 비용만 현장에서 직접 내시면 됩니다." },
      { q: "어떤 언어로 요청할 수 있나요?", a: "영어, 일본어, 중국어, 한국어로 적으시면 됩니다. 식당과는 한국어로 연락합니다." },
      { q: "예약은 누가 하나요?", a: "데스크의 사람이 합니다. AI는 조사와 플랜 작성을 맡고, 전화나 온라인 예약은 사람이 직접 진행합니다." },
      { q: "안내는 어떻게 받나요?", a: "이메일과, 진행 상황을 볼 수 있는 전용 링크로 안내합니다." },
      { q: "예약이 꼭 되나요?", a: "보장하지는 않습니다. 인기 있는 곳은 자리가 없을 수 있습니다. 식당의 답을 그대로 전해 드리고, 1순위가 안 되면 다음 후보를 제안합니다." },
    ],
  },
  hero: {
    title: ["나만의", "한국 AI 데스크"],
    lead: "한국어 전화 예약부터 임원급 비즈니스 지원까지. 첫 플랜은 무료입니다.",
    primary: "요청 시작하기",
    secondary: "작동 방식 보기",
    scroll: "아래로 스크롤",
    chips: en.hero.chips,
  },
  demo: {
    title: "편한 언어로 요청하세요. 한국어로 처리합니다.",
    lead: "회식, 가족 모임, 손님 접대처럼 조건이 까다로운 자리일수록 찾는 데 시간이 듭니다. 인원, 예산, 지역, 못 먹는 음식을 적어 주시면 후보를 비교해 드리고, 전화 예약도 대신합니다. 한국어가 서툰 분은 영어, 일본어, 중국어로 적으셔도 됩니다.",
    points: [
      { title: "한 번만 적으면 됩니다", body: "영어, 일본어, 중국어로. 한국어를 몰라도 됩니다." },
      { title: "무료 플랜을 먼저 받습니다", body: "선택지를 조사해 플랜으로 보내 드립니다. 카드 등록도, 요금도 없습니다." },
      { title: "모든 단계를 확인합니다", body: "전용 링크에서 진행 상황과 확정 내용을 볼 수 있습니다." },
    ],
    phone: {
      header: "K-Concierge 데스크",
      status: "예시 요청",
      user: en.demo.phone.user,
      steps: ["요청 확인 중", "식당 3곳 비교 중", "운영자가 전화를 승인함"],
      calling: "한국어로 식당에 전화하는 중",
      doneTitle: "예약 확정",
      doneRows: [["일시", "금요일 19:00"], ["인원", "4명, 룸"], ["예약자", "J. CARTER"]],
      reply: en.demo.phone.reply,
    },
  },
  services: {
    title: "데스크가 맡는 일",
    lead: "다섯 가지 도움을 한곳에서 요청합니다.",
    items: [
      { title: "식당과 핫플", body: "온라인 예약을 받지 않는 곳에 전화로 예약합니다.", example: "청담 오마카세 카운터석" },
      { title: "병원과 뷰티", body: "피부과, 치과, 헤어, 스파 예약을 조건까지 확인해 잡습니다.", example: "호텔 근처 영어 가능한 피부과" },
      { title: "비즈니스 지원", body: "통역사, 미팅룸, 출장 일정에 필요한 준비를 맡습니다.", example: "계약 미팅 통역" },
      { title: "쇼핑과 배송", body: "한국 사이트에서 주문해 체류 중에 호텔로 받게 합니다.", example: "출국 전 K-뷰티 배송" },
      { title: "긴급 현지 도움", body: "분실물, 갑작스러운 진료, 오지 않는 택시.", example: "택시에 휴대폰을 두고 내림" },
    ],
  },
  agents: {
    title: "AI 비서 넷, 직접 전화하는 사람 하나.",
    lead: "AI 비서가 조사하고 기획하고 지켜봅니다. 전화, 예약, 결제는 데스크의 사람이 직접 합니다.",
    items: [
      { name: "듀엣", role: "기획과 견적", body: "요청을 분석해 일정표와 견적을 만들고 마지막에 결과를 검수합니다." },
      { name: "스카우트", role: "리서치", body: "장소, 가격, 교통편을 병렬로 비교합니다." },
      { name: "뮤즈", role: "소셜과 소싱", body: "Instagram, Threads 메시지에 답하고 제휴 옵션을 찾습니다." },
      { name: "데스크 운영자", role: "현지 실행", body: "사람이 한국어로 직접 전화하고 예약합니다." },
      { name: "닷", role: "체류 모니터", body: "출국까지 리마인드를 보내고 변경을 추적합니다." },
    ],
    approval: "운영자 승인",
    safety: [
      { title: "전화는 사람이 합니다", body: "전화, 예약, 구매는 봇이 아니라 운영자가 직접 처리합니다." },
      { title: "결제 전에 견적부터", body: "수수료를 먼저 확인합니다. 작업은 결제 후 시작됩니다." },
      { title: "모든 단계를 한 페이지에서", body: "전용 링크에서 상태, 수수료, 최종 브리핑을 봅니다." },
    ],
  },
  pricing: {
    title: "무료로 시작하세요",
    lead: "찾아 드린 결과를 먼저 보고 결정하세요. 실행을 맡길 때만 결제합니다.",
    plans: [
      { name: "무료 플랜", price: "$0", unit: "카드 등록 없음", body: "요청을 조사해 선택지와 플랜, 확정 수수료를 보내 드립니다.", cta: "무료로 시작", featured: true },
      { name: "건당 결제", price: "$9", unit: "부터, 건당", body: "진행을 원하시면 전화와 예약을 대신 해 드립니다.", cta: "무료로 시작" },
      { name: "VIP Stay Pass", price: "$149", unit: "주당", body: "체류 기간 내내 데스크를 이용합니다. 월 $399.", cta: "패스 문의하기" },
    ],
    note: "데스크 수수료만 해당합니다. 식사, 시술, 통역, 상품 대금은 제공 업체에 직접 지불합니다.",
  },
  faq: {
    title: "자주 묻는 질문",
    items: [
      { q: "어떤 언어로 요청할 수 있나요?", a: "영어, 일본어, 중국어, 한국어입니다. 업체와는 데스크가 한국어로 소통합니다." },
      { q: "결제는 언제 하나요?", a: "실행을 맡길 때만 결제합니다. 리서치와 플랜은 무료이고, 전화나 예약을 맡기실 때 데스크 수수료를 냅니다." },
      { q: "AI 비서가 알아서 실행하나요?", a: "아닙니다. 리서치와 기획은 자동이지만 전화, 예약, 구매는 데스크의 사람이 직접 합니다." },
      { q: "결과는 어떻게 받나요?", a: "WhatsApp, Instagram DM, 이메일 중 선택한 채널로 받습니다. 진행 상황을 보는 전용 링크도 드립니다." },
      { q: "앱을 설치해야 하나요?", a: "아닙니다. 브라우저에서 바로 쓰고, 원하면 홈 화면에 추가할 수 있습니다." },
    ],
  },
  cta: { title: ["한국에서 필요한 것을", "알려 주세요."], button: "요청 시작하기" },
  quick: {
    message: "무엇이 필요하신가요?",
    messagePlaceholder: "이번 주 금요일 저녁 7시, 강남에서 4명 저녁 식사. 가능하면 룸으로 부탁드립니다.",
    name: "이름",
    channel: "연락받을 채널",
    handle: { EMAIL: "이메일 주소", WHATSAPP: "WhatsApp 번호", INSTAGRAM: "Instagram 아이디" },
    handlePlaceholder: { EMAIL: "you@example.com", WHATSAPP: "+82 10 1234 5678", INSTAGRAM: "@yourname" },
    submit: "요청 보내기",
    sending: "보내는 중",
    more: "날짜, 예산, Stay Pass 추가하기",
    note: "접수는 무료입니다. 플랜과 확정 수수료를 보내 드리고, 실행을 맡기실 때만 결제합니다.",
    errors: {
      fields: "표시된 항목을 확인해 주세요.",
      generic: "요청을 보내지 못했습니다. 다시 시도해 주세요.",
      network: "연결되지 않았습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.",
      rate: "요청이 너무 많습니다. 몇 분 뒤 다시 시도해 주세요.",
    },
    done: { title: "요청을 접수했습니다", line: "무료 플랜을 준비하고 있습니다. 접수 번호를 보관해 주세요.", track: "내 요청 페이지 열기" },
  },
  footer: { rights: "K-Concierge AI", operator: "운영자 로그인", install: "브라우저에서 바로 사용합니다. 설치가 필요 없습니다." },
};

export const siteCopy: Record<Locale, SiteCopy> = { en, ko };
