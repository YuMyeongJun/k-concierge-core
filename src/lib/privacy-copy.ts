import type { Locale } from "@/lib/i18n";

/**
 * Privacy notice and consent wording, shared by both request forms and the
 * /privacy page. Safe for client and server.
 *
 * This is a working draft that describes what the code actually does. The
 * operator details (legal name, contact, retention periods) are read from
 * `PRIVACY_OPERATOR` below and must be confirmed, and the text reviewed by
 * counsel, before real customers use the service.
 */

/** Fill these in before launch. Shown on the /privacy page. */
export const PRIVACY_OPERATOR = {
  name: "K-Concierge AI",
  /** Set NEXT_PUBLIC_PRIVACY_CONTACT where the site is hosted, so the address stays out of the repository. */
  contact: process.env.NEXT_PUBLIC_PRIVACY_CONTACT?.trim() || "privacy@example.com",
  /** How long a finished request is kept before its personal data is erased (scripts/privacy.ts purge). */
  retentionDays: 180,
};

export type PrivacyCopy = {
  consentLabel: string;
  consentHint: string;
  consentLink: string;
  consentRequired: string;
  href: string;
  title: string;
  updated: string;
  draft: string;
  sections: { heading: string; body: string[] }[];
};

const en: PrivacyCopy = {
  consentLabel: "I agree to the collection and use of my information to handle this request",
  consentHint:
    "We use your name, contact and request to arrange what you asked for. Parts of it are shared with the venue we contact for you and processed by AI and payment providers outside Korea. Please do not send passport, ID or card numbers.",
  consentLink: "Privacy notice",
  consentRequired: "Please agree to the privacy notice to send your request.",
  href: "/privacy",
  title: "Privacy notice",
  updated: "Last updated 21 December 2026",
  draft: "",
  sections: [
    {
      heading: "What we collect",
      body: [
        "Your name, the contact you choose (email address, WhatsApp number or Instagram handle), your preferred language, and the request you write, including any date, party size, budget and area you give.",
        "If your request concerns a clinic or beauty appointment, what you write may include health information. We use it only to make that booking. Tell us only what the provider needs to know.",
        "We do not ask for and do not need passport numbers, ID numbers or card numbers. Card details are entered on the payment provider's page and never reach us.",
      ],
    },
    {
      heading: "Why we use it",
      body: [
        "To research options, prepare your plan and quote, make the phone calls and bookings you ask for, send you updates and your briefing, and take payment of the desk fee.",
        "We do not use your information for advertising and we do not sell it.",
      ],
    },
    {
      heading: "Who receives it",
      body: [
        "The venue or provider we contact for you (restaurant, clinic, interpreter, shop): the name for the booking, party size and what is needed to book. Nothing else.",
        "The AI service provider that processes requests on our instructions: Anthropic (Claude). Each task is sent only what it needs; the research assistant receives no name or contact details.",
        "Stripe for payment, and our email and messaging delivery providers for the messages we send you.",
        "Several of these providers are located in the United States, so your information is transferred outside Korea when we handle your request.",
      ],
    },
    {
      heading: "How long we keep it",
      body: [
        `We erase your name, contact, request text, plans, briefings and messages ${PRIVACY_OPERATOR.retentionDays} days after your request is closed or cancelled. Payment records are kept for the period required by law, without your request text.`,
      ],
    },
    {
      heading: "Your choices",
      body: [
        "You can ask us at any time for a copy of your information, to correct it, or to erase it, and you can withdraw your consent. If you withdraw before the work is done we stop and erase your request.",
        `Contact: ${PRIVACY_OPERATOR.contact}`,
      ],
    },
    {
      heading: "Your request page",
      body: [
        "The link to your request page is private to you. Anyone who has the link can see your request and briefing, so share it only with people you want to see them.",
      ],
    },
  ],
};

const ko: PrivacyCopy = {
  consentLabel: "요청 처리를 위한 개인정보 수집·이용에 동의합니다",
  consentHint:
    "이름, 연락처, 요청 내용을 요청하신 일을 처리하는 데 사용합니다. 일부는 대신 연락하는 업체에 전달되며, 국외의 AI·결제 서비스 제공자가 처리합니다. 여권번호, 신분증 번호, 카드번호는 보내지 마세요.",
  consentLink: "개인정보 처리 안내",
  consentRequired: "요청을 보내려면 개인정보 처리 안내에 동의해 주세요.",
  href: "/ko/privacy",
  title: "개인정보 처리 안내",
  updated: "최종 수정 2026년 12월 21일",
  draft: "",
  sections: [
    {
      heading: "수집하는 정보",
      body: [
        "이름, 선택하신 연락처(이메일 주소, WhatsApp 번호 또는 Instagram 아이디), 사용 언어, 작성하신 요청 내용과 함께 입력하신 날짜, 인원, 예산, 지역.",
        "병원·뷰티 예약 요청에는 건강에 관한 정보가 포함될 수 있습니다. 이 정보는 해당 예약에만 사용합니다. 업체가 알아야 할 내용만 적어 주세요.",
        "여권번호, 신분증 번호, 카드번호는 요청하지 않으며 필요하지 않습니다. 카드 정보는 결제 대행사의 화면에 직접 입력되며 저희에게 전달되지 않습니다.",
      ],
    },
    {
      heading: "이용 목적",
      body: [
        "선택지 조사, 플랜과 견적 작성, 요청하신 전화와 예약 진행, 진행 상황과 브리핑 안내, 데스크 수수료 결제.",
        "광고에 사용하지 않으며 판매하지 않습니다.",
      ],
    },
    {
      heading: "제공받는 자와 처리 위탁",
      body: [
        "대신 연락하는 업체(식당, 병원, 통역사, 매장): 예약자 이름, 인원 등 예약에 필요한 정보만 전달합니다.",
        "저희 지시에 따라 요청을 처리하는 AI 서비스 제공자: Anthropic(Claude). 각 작업에는 필요한 정보만 전달하며, 리서치 담당에는 이름과 연락처를 전달하지 않습니다.",
        "결제를 위한 Stripe, 안내 메시지 발송을 위한 이메일·메시지 발송 서비스.",
        "이들 중 여러 곳이 미국에 있어, 요청을 처리하는 과정에서 개인정보가 국외로 이전됩니다.",
      ],
    },
    {
      heading: "보유 기간",
      body: [
        `요청이 종료되거나 취소된 날부터 ${PRIVACY_OPERATOR.retentionDays}일 뒤에 이름, 연락처, 요청 내용, 플랜, 브리핑, 메시지를 삭제합니다. 결제 기록은 요청 내용 없이 법령이 정한 기간 동안 보관합니다.`,
      ],
    },
    {
      heading: "이용자의 권리",
      body: [
        "언제든지 개인정보의 열람, 정정, 삭제를 요청하거나 동의를 철회할 수 있습니다. 작업이 끝나기 전에 철회하시면 작업을 중단하고 요청을 삭제합니다.",
        `문의: ${PRIVACY_OPERATOR.contact}`,
      ],
    },
    {
      heading: "요청 페이지 링크",
      body: ["요청 페이지 링크는 본인 전용입니다. 링크를 가진 사람은 요청과 브리핑을 볼 수 있으니 보여 주고 싶은 사람에게만 공유하세요."],
    },
  ],
};

export const privacyCopy: Record<Locale, PrivacyCopy> = { en, ko };
