/**
 * Shared vocabulary for the whole app. Safe to import from client and server code:
 * nothing here touches the database, the environment, or Node APIs.
 */

export const AGENTS = ["DUET", "PICKLE", "MUSE", "DOTS", "GROK"] as const;
export type AgentCode = (typeof AGENTS)[number];

export const AGENT_META: Record<
  AgentCode,
  { name: string; nameKo: string; platform: string; role: string; roleKo: string; dir: string }
> = {
  DUET: { name: "Duet", nameKo: "듀엣", platform: "Claude", role: "PM & Billing", roleKo: "기획·견적·검수", dir: "01-duet" },
  // The execution step is done by a person at the desk. The code stays PICKLE so stored tickets and webhooks keep working.
  PICKLE: { name: "Desk operator", nameKo: "운영자 실행", platform: "Operator", role: "Local Execution", roleKo: "전화·예약 직접 처리", dir: "02-pickle" },
  MUSE: { name: "Muse", nameKo: "뮤즈", platform: "Claude", role: "Social & Sourcing", roleKo: "DM·제휴 소싱", dir: "03-muse" },
  DOTS: { name: "Dots", nameKo: "닷", platform: "Claude", role: "Long-term Monitor", roleKo: "체류 모니터링", dir: "04-dots" },
  // Role names are our own. The research role was first planned on another vendor; its code stays GROK for stored tickets.
  GROK: { name: "Scout", nameKo: "스카우트", platform: "Claude", role: "Parallel Research", roleKo: "병렬 리서치", dir: "05-grok" },
};

export const CATEGORIES = ["DINING", "MEDICAL_BEAUTY", "BUSINESS", "SHOPPING", "EMERGENCY", "GENERAL"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, { en: string; ko: string }> = {
  DINING: { en: "Restaurant reservation", ko: "식당·핫플 예약" },
  MEDICAL_BEAUTY: { en: "Clinic & beauty booking", ko: "병원·뷰티 예약" },
  BUSINESS: { en: "Business interpreter & meetings", ko: "비즈니스 통역·미팅" },
  SHOPPING: { en: "Shopping & delivery", ko: "쇼핑·배송 대행" },
  EMERGENCY: { en: "Urgent local help", ko: "긴급 트러블슈팅" },
  GENERAL: { en: "General concierge", ko: "일반 컨시어지" },
};

export const LANGUAGES = ["en", "ja", "zh", "ko"] as const;
export type Language = (typeof LANGUAGES)[number];
export const LANGUAGE_LABEL: Record<Language, string> = { en: "English", ja: "日本語", zh: "中文", ko: "한국어" };

export const CONTACT_CHANNELS = ["WHATSAPP", "INSTAGRAM", "EMAIL"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export const CONTACT_LABEL: Record<ContactChannel, string> = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram DM",
  EMAIL: "Email",
};

export const CURRENCIES = ["USD", "KRW", "JPY", "CNY", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const PLANS = ["PAY_PER_TASK", "VIP_WEEKLY", "VIP_MONTHLY"] as const;
export type Plan = (typeof PLANS)[number];
export const PLAN_LABEL_KO: Record<Plan, string> = {
  PAY_PER_TASK: "건당 결제",
  VIP_WEEKLY: "VIP Stay Pass 주간",
  VIP_MONTHLY: "VIP Stay Pass 월간",
};

export const PLAN_LABEL: Record<Plan, string> = {
  PAY_PER_TASK: "Pay per task",
  VIP_WEEKLY: "VIP Stay Pass · 1 week",
  VIP_MONTHLY: "VIP Stay Pass · 1 month",
};

export const REQUEST_SOURCES = ["WEB", "INSTAGRAM_DM", "THREADS_DM", "ADMIN"] as const;
export type RequestSource = (typeof REQUEST_SOURCES)[number];

export const URGENCIES = ["NORMAL", "URGENT"] as const;
export type Urgency = (typeof URGENCIES)[number];

/** Lifecycle of a customer request. Transitions are enforced in orchestrator/state-machine.ts. */
export const REQUEST_STATUSES = [
  "PLANNED",
  "QUOTED",
  "PAID",
  "IN_PROGRESS",
  "REVIEW",
  "DELIVERED",
  "CLOSED",
  "CANCELLED",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABEL: Record<RequestStatus, { en: string; ko: string; customer: string }> = {
  PLANNED: { en: "New", ko: "신규 접수", customer: "Received. We are preparing your free plan" },
  QUOTED: { en: "Quoted", ko: "플랜·견적 발송", customer: "Your free plan is ready" },
  PAID: { en: "Paid", ko: "결제 완료", customer: "Payment received. Work is starting" },
  IN_PROGRESS: { en: "In progress", ko: "진행 중", customer: "In progress" },
  REVIEW: { en: "Review", ko: "검수·브리핑", customer: "Final check before we brief you" },
  DELIVERED: { en: "Delivered", ko: "브리핑 완료", customer: "Completed, briefing sent" },
  CLOSED: { en: "Closed", ko: "종료", customer: "Closed" },
  CANCELLED: { en: "Cancelled", ko: "취소", customer: "Cancelled" },
};

/** Columns of the operator kanban, in order. Closed and cancelled requests are listed, not boarded. */
export const BOARD_COLUMNS: RequestStatus[] = ["PLANNED", "QUOTED", "PAID", "IN_PROGRESS", "REVIEW", "DELIVERED"];

export const TASK_STATUSES = [
  "QUEUED",
  "NEEDS_APPROVAL",
  "DISPATCHED",
  "IN_PROGRESS",
  "NEEDS_INPUT",
  "DONE",
  "FAILED",
  "CANCELLED",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABEL: Record<TaskStatus, { en: string; ko: string }> = {
  QUEUED: { en: "Queued", ko: "대기" },
  NEEDS_APPROVAL: { en: "Needs approval", ko: "승인 필요" },
  DISPATCHED: { en: "Dispatched", ko: "지시 완료" },
  IN_PROGRESS: { en: "In progress", ko: "진행 중" },
  NEEDS_INPUT: { en: "Needs input", ko: "확인 필요" },
  DONE: { en: "Done", ko: "완료" },
  FAILED: { en: "Failed", ko: "실패" },
  CANCELLED: { en: "Cancelled", ko: "취소" },
};

export const PAYMENT_STATUSES = ["UNPAID", "PENDING", "PAID", "REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BRIEFING_STATUSES = ["NONE", "DRAFT", "SENT"] as const;
export type BriefingStatus = (typeof BRIEFING_STATUSES)[number];

export const NOTIFICATION_KINDS = ["RECEIVED", "QUOTE", "PAYMENT", "UPDATE", "BRIEFING"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type QuoteLineItem = { label: string; amountCents: number };

/** Service fee per category, in US cents. Third-party costs are billed at cost and are not included. */
export const CATEGORY_FEE_CENTS: Record<Category, number> = {
  DINING: 900,
  MEDICAL_BEAUTY: 1500,
  BUSINESS: 4900,
  SHOPPING: 1900,
  EMERGENCY: 2900,
  GENERAL: 1200,
};
export const URGENT_SURCHARGE_CENTS = 1000;
export const PLAN_PRICE_CENTS: Record<Exclude<Plan, "PAY_PER_TASK">, number> = {
  VIP_WEEKLY: 14900,
  VIP_MONTHLY: 39900,
};

export const KST = "Asia/Seoul";

export function formatMoney(cents: number, currency = "USD"): string {
  const zeroDecimal = currency === "KRW" || currency === "JPY";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: zeroDecimal || cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: zeroDecimal ? 0 : 2,
  }).format(zeroDecimal ? cents : cents / 100);
}

/** "Sat, 14 Mar 2026, 19:00 KST" — or without the time when the customer gave only a date. */
export function formatKst(date: Date | string | null | undefined, withTime = true, locale: "en" | "ko" = "en"): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  const day = new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-GB", {
    timeZone: KST,
    weekday: "short",
    day: "numeric",
    month: locale === "ko" ? "numeric" : "short",
    year: "numeric",
  }).format(d);
  if (!withTime) return day;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: KST,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return locale === "ko" ? `${day} ${time}` : `${day}, ${time} KST`;
}

/** ISO 8601 string carrying the +09:00 offset, which is what every agent schema expects. */
export function toKstIso(date: Date | null | undefined): string | null {
  if (!date) return null;
  const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return shifted.toISOString().replace(/\.\d{3}Z$/, "+09:00");
}

/** Interprets a calendar date (and optional HH:mm) as Korea Standard Time. */
export function kstDate(date: string, time?: string | null): Date {
  return new Date(`${date}T${time && /^\d{2}:\d{2}$/.test(time) ? time : "00:00"}:00+09:00`);
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function isOneOf<const T extends readonly string[]>(list: T, value: unknown): value is T[number] {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}
