import {
  AGENT_META,
  CATEGORY_LABEL,
  KST,
  parseJson,
  toKstIso,
  type AgentCode,
  type Category,
  type ContactChannel,
  type Language,
  type Plan,
  type QuoteLineItem,
  type Urgency,
} from "@/lib/domain";
import { PARTNERS } from "@/lib/partners";
import { priceList } from "./pricing";

/**
 * Builds what the operator copies into each agent: a task message whose `Input`
 * block is bound to live request data and conforms to that agent's
 * `agents/<dir>/io-schema.json#/$defs/input`.
 *
 * Built at read time, not stored, so a Pickle prompt copied after Grok reports
 * already contains Grok's shortlist, and an approval shows up the moment it is given.
 */

export type PromptRequest = {
  code: string;
  customerName: string;
  contactChannel: string;
  contactHandle: string;
  language: string;
  message: string;
  categories: string;
  urgency: string;
  serviceDate: Date | null;
  serviceHasTime: boolean;
  serviceDateEnd: Date | null;
  partySize: number | null;
  budgetAmount: number | null;
  budgetCurrency: string | null;
  location: string | null;
  plan: string;
  quoteAmountCents: number;
  quoteLineItems: string;
};

export type PromptTask = {
  id: string;
  agent: string;
  type: string;
  status: string;
  priority: string;
  approvedAt: Date | null;
  params: string;
  result: string | null;
  resultSummary: string | null;
};

export type PromptContext = {
  request: PromptRequest;
  task: PromptTask;
  /** Every ticket on the same request, including `task` itself. */
  siblings: PromptTask[];
  trackingUrl: string;
  now: Date;
};

type PriorResult = { agent: AgentCode; taskType: string; summary: string; result: Record<string, unknown> | null };

const MAX_PRIOR_RESULT_CHARS = 6000;

function priorResults(ctx: PromptContext): PriorResult[] {
  return ctx.siblings
    .filter((sibling) => sibling.id !== ctx.task.id && sibling.status === "DONE" && sibling.resultSummary)
    .map((sibling) => ({
      agent: sibling.agent as AgentCode,
      taskType: sibling.type,
      summary: sibling.resultSummary ?? "",
      // Large payloads are summarized only, to keep the pasted message a sensible size.
      result:
        sibling.result && sibling.result.length <= MAX_PRIOR_RESULT_CHARS
          ? parseJson<Record<string, unknown> | null>(sibling.result, null)
          : null,
    }));
}

function requestBlock(request: PromptRequest) {
  return {
    originalMessage: request.message,
    categories: parseJson<Category[]>(request.categories, ["GENERAL"]),
    serviceDate: toKstIso(request.serviceDate),
    serviceDateEnd: toKstIso(request.serviceDateEnd),
    partySize: request.partySize,
    budget:
      request.budgetAmount != null && request.budgetCurrency
        ? { amount: request.budgetAmount, currency: request.budgetCurrency }
        : null,
    location: request.location,
    timezone: KST,
  };
}

/** Each agent receives only the customer details its job needs. Grok gets no identity at all. */
function customerBlock(agent: AgentCode, request: PromptRequest) {
  const language = request.language as Language;
  const contactChannel = request.contactChannel as ContactChannel;
  switch (agent) {
    case "GROK":
      return { language };
    case "PICKLE":
      return { name: request.customerName, language };
    case "MUSE":
      return { name: request.customerName, language, contactChannel, contactHandle: request.contactHandle };
    default:
      return { name: request.customerName, language, contactChannel };
  }
}

function koreanDate(date: Date | null, withTime: boolean): string {
  if (!date) return "[요청문에 적힌 날짜·시간]";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: KST,
    month: "long",
    day: "numeric",
    weekday: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(date);
}

function callScript(request: PromptRequest, taskType: string, category: Category): string {
  const when = koreanDate(request.serviceDate, request.serviceHasTime);
  const party = request.partySize ? `${request.partySize}명` : "[요청문에 적힌 인원]";
  const opening = "안녕하세요, 외국인 고객을 대신해 연락드리는 컨시어지 서비스 K-Concierge입니다.";
  const name = request.customerName.toUpperCase();

  if (taskType === "urgent_call") {
    return `${opening} 저희 고객이 급한 도움이 필요해 대신 문의드립니다. 상황을 설명드리고 지금 가능한 조치를 여쭙고자 합니다.`;
  }
  if (taskType === "purchase_proxy") {
    return `${opening} 고객이 요청한 상품의 재고와 가격, 배송 가능 일정을 확인하고 주문을 진행하고자 합니다.`;
  }
  switch (category) {
    case "DINING":
      return `${opening} ${when}에 ${party} 예약이 가능한지 문의드립니다. 예약자 성함은 ${name}입니다. 가능하면 룸 여부, 예약금, 취소 규정도 함께 안내 부탁드립니다.`;
    case "MEDICAL_BEAUTY":
      return `${opening} ${when}에 외국인 고객 ${party} 예약이 가능한지 문의드립니다. 예약자 성함은 ${name}입니다. 외국어 응대 가능 여부와 상담·시술 비용, 준비물도 안내 부탁드립니다.`;
    case "BUSINESS":
      return `${opening} ${when}에 진행되는 비즈니스 미팅의 통역 및 일정 확정을 위해 연락드렸습니다. 고객 성함은 ${name}입니다. 가능 여부와 요금, 최소 이용 시간, 미팅 장소를 확인 부탁드립니다.`;
    default:
      return `${opening} ${when}, ${party} 기준으로 예약 가능 여부를 문의드립니다. 예약자 성함은 ${name}입니다.`;
  }
}

type GrokFinding = { name?: string; phone?: string | null; url?: string | null };

/** The research track whose findings a Pickle ticket acts on. Ids are set in planner.ts. */
const TRACK_FOR_CATEGORY: Record<Category, string> = {
  DINING: "dining",
  MEDICAL_BEAUTY: "clinic-beauty",
  BUSINESS: "business",
  SHOPPING: "price-compare",
  EMERGENCY: "urgent",
  GENERAL: "general",
};

/**
 * Pickle's default target is Grok's first pick on the track for this ticket,
 * unless the operator set one by hand. A request for a dinner and a clinic has
 * two Pickle tickets, and each must get its own venue, never simply the first
 * finding in the report.
 */
function pickleTarget(ctx: PromptContext, params: Record<string, unknown>) {
  const manual = params.target as { name?: string | null; phone?: string | null; url?: string | null } | undefined;
  if (manual && (manual.name || manual.phone || manual.url)) {
    return { name: manual.name ?? null, phone: manual.phone ?? null, url: manual.url ?? null };
  }
  const grok = ctx.siblings.find((sibling) => sibling.agent === "GROK" && sibling.status === "DONE" && sibling.result);
  const tracks = parseJson<{ tracks?: { id?: string; findings?: GrokFinding[] }[] } | null>(grok?.result, null)?.tracks ?? [];
  const wanted = ctx.task.type === "web_booking" ? "transport" : TRACK_FOR_CATEGORY[(params.category as Category | undefined) ?? "GENERAL"];
  // With a single track there is nothing to confuse; otherwise only the matching track counts.
  const track = tracks.find((candidate) => candidate.id === wanted) ?? (tracks.length === 1 ? tracks[0] : undefined);
  const first = track?.findings?.[0];
  return { name: first?.name ?? null, phone: first?.phone ?? null, url: first?.url ?? null };
}

type PickleResult = {
  outcome?: string;
  venue?: { name?: string | null; address?: string | null };
  reservation?: {
    dateTime?: string | null;
    nameOnBooking?: string | null;
    depositKrw?: number | null;
    depositDueAt?: string | null;
    cancellationPolicy?: string | null;
  } | null;
};

function endOfDay(date: Date | null): Date | null {
  return date ? new Date(date.getTime() + 86_340_000) : null;
}

function watchItems(ctx: PromptContext) {
  const categories = parseJson<Category[]>(ctx.request.categories, ["GENERAL"]);
  const executed = ctx.siblings.filter((sibling) => sibling.agent === "PICKLE");
  if (executed.length === 0) {
    return categories.map((category, index) => ({
      id: `${category.toLowerCase()}-${index + 1}`,
      label: CATEGORY_LABEL[category].en,
      category,
      at: toKstIso(ctx.request.serviceDate),
      details: "No booking is needed for this item, or none has been made yet.",
    }));
  }
  return executed.map((sibling, index) => {
    const params = parseJson<{ category?: Category }>(sibling.params, {});
    const category = params.category ?? "GENERAL";
    const result = sibling.status === "DONE" ? parseJson<PickleResult | null>(sibling.result, null) : null;
    const reservation = result?.reservation;
    const details = result
      ? [
          `Outcome: ${result.outcome ?? "unknown"}.`,
          result.venue?.name ? `Venue: ${result.venue.name}.` : "",
          result.venue?.address ? `Address: ${result.venue.address}.` : "",
          reservation?.nameOnBooking ? `Booked under ${reservation.nameOnBooking}.` : "",
          reservation?.depositKrw ? `Deposit KRW ${reservation.depositKrw}, due ${reservation.depositDueAt ?? "unknown"}.` : "",
          reservation?.cancellationPolicy ? `Cancellation: ${reservation.cancellationPolicy}` : "",
          // The desk operator reports in one sentence, not in fields; that sentence carries the venue and the time.
          sibling.resultSummary ? `Reported by the desk: ${sibling.resultSummary}` : "",
          !reservation?.dateTime ? "The time of day is in the report above; the date field below carries the date only." : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "Not yet confirmed. The desk has not reported a result.";
    return {
      id: `${category.toLowerCase()}-${index + 1}`,
      label: CATEGORY_LABEL[category].en,
      category,
      at: reservation?.dateTime ?? toKstIso(ctx.request.serviceDate),
      details,
    };
  });
}

function agentParams(ctx: PromptContext): Record<string, unknown> {
  const { request, task } = ctx;
  const params = parseJson<Record<string, unknown>>(task.params, {});
  const now = toKstIso(ctx.now);

  switch (task.agent as AgentCode) {
    case "DUET":
      return {
        pricing: {
          plan: request.plan as Plan,
          currency: "USD",
          estimateCents: request.quoteAmountCents,
          lineItems: parseJson<QuoteLineItem[]>(request.quoteLineItems, []),
          priceList: priceList(),
        },
        briefingLanguage: request.language === "ko" ? "ko" : "en",
      };
    case "PICKLE": {
      const category = (params.category as Category | undefined) ?? "GENERAL";
      return {
        approval: { approved: task.approvedAt != null, approvedAt: toKstIso(task.approvedAt) },
        target: pickleTarget(ctx, params),
        bookingName: request.customerName.toUpperCase(),
        fallbackOptions: (params.fallbackOptions as string[] | undefined) ?? [],
        spendLimitKrw: typeof params.spendLimitKrw === "number" ? params.spendLimitKrw : 0,
        callScriptKo: callScript(request, task.type, category),
      };
    }
    case "MUSE":
      return {
        platform: (params.platform as string | undefined) ?? (request.contactChannel === "INSTAGRAM" ? "INSTAGRAM" : null),
        handle: request.contactChannel === "INSTAGRAM" ? request.contactHandle : null,
        sendMode: "draft",
        sourcingBrief: (params.sourcingBrief as string | undefined) ?? null,
        partnerList: PARTNERS,
        links: { trackingUrl: ctx.trackingUrl, paymentUrl: null },
      };
    case "DOTS":
      return {
        now,
        stayWindow: {
          start: toKstIso(request.serviceDate),
          // Dates are stored at midnight; the window runs to the end of the last day.
          end: toKstIso(endOfDay(request.serviceDateEnd ?? request.serviceDate)),
        },
        watchItems: watchItems(ctx),
        changeEvent: null,
      };
    case "GROK":
      return {
        now,
        maxOptions: typeof params.maxOptions === "number" ? params.maxOptions : 3,
        researchTracks: params.researchTracks ?? [],
      };
  }
}

const OBJECTIVES: Record<string, string> = {
  intake_quote:
    "Read the customer's request, list only the questions that block execution, draft the itinerary in KST, and confirm or correct the quote using the supplied price list.",
  final_qa_briefing:
    "Check every agent result against what the customer asked for, list any issue for the operator, and write the briefing message the customer will receive, in the language given by briefingLanguage (en: English, ko: Korean).",
  phone_reservation:
    "Phone the target in Korean, secure the booking described in the request, confirm deposit and cancellation terms, and read the details back before hanging up.",
  web_booking:
    "Complete the booking on the target Korean website for the date and party in the request. Stop before any identity verification or any charge above the spend limit.",
  purchase_proxy:
    "Order the requested items from the target seller within the spend limit and arrange delivery inside the customer's stay.",
  urgent_call:
    "Phone the relevant place in Korean right away, explain the customer's situation, and report what can be done now and what the customer must do.",
  dm_intake: "Turn the incoming DM into a structured request and draft one reply asking for anything essential that is missing.",
  dm_followup:
    "Draft a reply in the customer's DM thread confirming that the desk has the request, including the tracking link once on its own line.",
  partner_sourcing: "Shortlist providers for the sourcing brief, partners first, with price, link, fit, and evidence for each.",
  stay_monitor: "Build the reminder schedule for every watch item across the stay window and flag conflicts or missing details.",
  check_in: "Report the reminders that are due now and anything that changed since the last check.",
  change_event: "Assess the reported change, what else it affects, and what the desk should do about it.",
  parallel_research: "Research every track in parallel and return verified, bookable options with a recommendation per track.",
};

/** Pickle works in Korean, so its objectives are written in Korean. */
const OBJECTIVES_KO: Record<string, string> = {
  phone_reservation:
    "대상 업체에 한국어로 전화해 요청 내용대로 예약을 확보하고, 예약금과 취소 규정을 확인한 뒤 끊기 전에 내용을 되읽어 확인하세요.",
  web_booking:
    "대상 국내 사이트에서 요청한 날짜와 인원으로 예약·예매를 진행하세요. 본인인증 단계나 한도를 넘는 결제 앞에서는 멈추고 보고하세요.",
  purchase_proxy: "대상 판매처에서 요청한 상품을 한도 내에서 주문하고, 고객 체류 기간 안에 배송되도록 처리하세요.",
  urgent_call: "관련 기관이나 업체에 즉시 한국어로 전화해 고객 상황을 설명하고, 지금 가능한 조치와 고객이 해야 할 일을 확인해 보고하세요.",
};

function constraints(ctx: PromptContext): string[] {
  const { request, task } = ctx;
  const list: string[] = ["All times are Korea Standard Time (UTC+9)."];
  if (request.serviceDate && !request.serviceHasTime) {
    list.push("The customer gave a date but no time of day; treat the time as open.");
  }
  if (!request.serviceDate) {
    list.push(
      "The date field was left empty. If request.originalMessage states a date or time, use exactly that; if it states none, do not assume one and ask through needsOperator.",
    );
  }
  if (request.budgetAmount != null && request.budgetCurrency) {
    list.push(`Stay within the customer's budget of ${request.budgetAmount} ${request.budgetCurrency}.`);
  }
  if (task.agent === "PICKLE") {
    list.push("Do nothing unless params.approval.approved is true.");
    list.push("Do not pay or commit to more than params.spendLimitKrw.");
  }
  list.push("Report only what you actually confirmed. Unknown values are null.");
  return list;
}

/** The JSON object bound into the task message. Conforms to the agent's input schema. */
export function buildAgentInput(ctx: PromptContext): Record<string, unknown> {
  const agent = ctx.task.agent as AgentCode;
  return {
    taskId: ctx.task.id,
    requestCode: ctx.request.code,
    agent,
    taskType: ctx.task.type,
    priority: ctx.task.priority as Urgency,
    customer: customerBlock(agent, ctx.request),
    request: requestBlock(ctx.request),
    objective:
      (agent === "PICKLE" ? OBJECTIVES_KO[ctx.task.type] : undefined) ??
      OBJECTIVES[ctx.task.type] ??
      "Carry out the task described in the request.",
    constraints: constraints(ctx),
    context: { priorResults: priorResults(ctx) },
    params: agentParams(ctx),
  };
}

/** The full message the operator pastes into the agent's chat. */
export function buildAgentPrompt(ctx: PromptContext): string {
  const agent = ctx.task.agent as AgentCode;
  const meta = AGENT_META[agent];
  const input = buildAgentInput(ctx);
  const schemaPath = `agents/${meta.dir}/io-schema.json`;
  const replySkeleton = `{"taskId":"${ctx.task.id}","agent":"${agent}","status":"DONE | NEEDS_INPUT | FAILED","summary":"one English sentence","result":{ … },"needsOperator":null}`;
  const json = JSON.stringify(input, null, 2);

  if (agent === "PICKLE") {
    return [
      `[K-CONCIERGE 작업 지시] ${ctx.request.code} · 실행 · ${ctx.task.type}${ctx.task.priority === "URGENT" ? " · 긴급" : ""}`,
      "",
      "시스템 프롬프트(agents/02-pickle/system-prompt.md)의 규칙에 따라 아래 작업을 수행하고, JSON 객체 하나로만 답하세요.",
      ctx.task.approvedAt
        ? "운영자 승인이 완료된 작업입니다. Input의 범위 안에서 실행하세요."
        : "아직 운영자 승인 전입니다. 실행하지 말고 NEEDS_INPUT으로 답하세요.",
      "",
      "## 목표",
      String(input.objective),
      "",
      "## Input",
      "```json",
      json,
      "```",
      "",
      "## 답변 형식",
      `시스템 프롬프트 끝의 출력 스키마(${schemaPath}#/$defs/output) 형식의 JSON 객체 하나. result 안의 필드는 그 스키마를 따릅니다:`,
      replySkeleton,
    ].join("\n");
  }

  return [
    `[K-CONCIERGE TASK] ${ctx.request.code} · ${meta.name} · ${ctx.task.type}${ctx.task.priority === "URGENT" ? " · URGENT" : ""}`,
    "",
    `Work under your K-Concierge system prompt (agents/${meta.dir}/system-prompt.md). Carry out the task below and reply with one JSON object only.`,
    "",
    "## Objective",
    String(input.objective),
    "",
    "## Input",
    "```json",
    json,
    "```",
    "",
    "## Reply format",
    `One JSON object matching the output schema at the end of your system prompt (${schemaPath}#/$defs/output). The fields inside result follow that schema:`,
    replySkeleton,
  ].join("\n");
}
