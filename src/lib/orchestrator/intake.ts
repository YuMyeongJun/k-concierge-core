import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import {
  AGENT_META,
  CATEGORY_LABEL,
  KST,
  formatMoney,
  kstDate,
  type AgentCode,
  type Category,
  type RequestSource,
} from "@/lib/domain";
import { trackingUrl } from "@/lib/env";
import { alertOperator, notifyCustomer } from "@/lib/notify";
import type { RequestInput } from "@/lib/validation";
import { classifyRequest } from "./classifier";
import { planTasks } from "./planner";
import { buildQuote } from "./pricing";

/**
 * Intake pipeline: classify → plan agent tickets → price → persist → notify.
 * Every entry point (the web form, the DM webhook, the seed script) calls this
 * one function, so a request is routed the same way wherever it came from.
 */

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRequestCode(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: KST, year: "2-digit", month: "2-digit", day: "2-digit" })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  let suffix = "";
  for (let i = 0; i < 4; i += 1) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `KC-${parts.year}${parts.month}${parts.day}-${suffix}`;
}

export type CreatedRequest = {
  id: string;
  code: string;
  publicToken: string;
  trackingUrl: string;
  categories: Category[];
  urgency: string;
  quote: { currency: string; totalCents: number; lineItems: { label: string; amountCents: number }[] };
  tasks: { agent: AgentCode; title: string; requiresApproval: boolean }[];
};

export async function createRequest(
  input: RequestInput,
  options: { source?: RequestSource; notify?: boolean; now?: Date } = {},
): Promise<CreatedRequest> {
  const source = options.source ?? "WEB";
  const now = options.now ?? new Date();

  const serviceDate = input.serviceDate ? kstDate(input.serviceDate, input.serviceTime) : null;
  const serviceDateEnd = input.serviceDateEnd ? kstDate(input.serviceDateEnd, "23:59") : null;

  const classification = classifyRequest({
    message: input.message,
    // A date with no time should not read as "happening within 24 hours" at midnight.
    serviceDate: input.serviceTime ? serviceDate : null,
    hint: input.category ?? null,
    now,
  });
  const specs = planTasks({
    categories: classification.categories,
    signals: classification.signals,
    urgency: classification.urgency,
    plan: input.plan,
    contactChannel: input.contactChannel,
    source,
    hasServiceDate: serviceDate != null,
  });
  const quote = buildQuote({
    categories: classification.categories,
    plan: input.plan,
    urgency: classification.urgency,
  });

  const routedTo = [...new Set(specs.map((spec) => AGENT_META[spec.agent].nameKo))].join(", ");
  const categoryNames = classification.categories.map((category) => CATEGORY_LABEL[category].en).join(" + ");

  const data = {
    publicToken: randomBytes(18).toString("base64url"),
    source,
    customerName: input.customerName,
    contactChannel: input.contactChannel,
    contactHandle: input.contactHandle,
    language: input.language,
    message: input.message,
    categories: JSON.stringify(classification.categories),
    primaryCategory: classification.primary,
    urgency: classification.urgency,
    serviceDate,
    serviceHasTime: Boolean(input.serviceDate && input.serviceTime),
    serviceDateEnd,
    partySize: input.partySize ?? null,
    budgetAmount: input.budgetAmount ?? null,
    budgetCurrency: input.budgetAmount != null ? (input.budgetCurrency ?? "USD") : null,
    location: input.location ?? null,
    plan: input.plan,
    privacyConsentAt: input.privacyConsent ? now : null,
    quoteAmountCents: quote.totalCents,
    quoteCurrency: quote.currency,
    quoteLineItems: JSON.stringify(quote.lineItems),
    createdAt: now,
    tasks: {
      create: specs.map((spec) => ({
        agent: spec.agent,
        type: spec.type,
        title: spec.title,
        stage: spec.stage,
        priority: spec.priority,
        status: spec.requiresApproval ? "NEEDS_APPROVAL" : "QUEUED",
        requiresApproval: spec.requiresApproval,
        requiresPayment: spec.requiresPayment,
        params: JSON.stringify(spec.params),
        createdAt: now,
      })),
    },
    events: {
      create: [
        { type: "REQUEST_RECEIVED", actor: "CUSTOMER", message: `요청 접수 (${source === "WEB" ? "웹" : source}).`, createdAt: now },
        {
          type: "REQUEST_ROUTED",
          actor: "SYSTEM",
          message: `분류: ${classification.categories.map((category) => CATEGORY_LABEL[category].ko).join(", ")}${classification.urgency === "URGENT" ? " (긴급)" : ""}. 티켓 ${specs.length}개 생성 (${routedTo}). 예상 수수료 ${formatMoney(quote.totalCents)}.`,
          createdAt: new Date(now.getTime() + 1),
        },
      ],
    },
  };

  // The code is random; on the rare collision, draw again.
  let created: { id: string; code: string; publicToken: string } | null = null;
  for (let attempt = 0; attempt < 4 && !created; attempt += 1) {
    try {
      created = await db.request.create({
        data: { ...data, code: generateRequestCode(now) },
        select: { id: true, code: true, publicToken: true },
      });
    } catch (error) {
      const isUniqueViolation = (error as { code?: string }).code === "P2002";
      if (!isUniqueViolation || attempt === 3) throw error;
    }
  }
  if (!created) throw new Error("Could not allocate a request code");

  const url = trackingUrl(created.publicToken);

  if (options.notify !== false) {
    await notifyCustomer(created.id, "RECEIVED", {
      subject: `We have your request · ${created.code}`,
      body: [
        `Hello ${input.customerName.trim().split(/\s+/)[0]},`,
        "",
        `Thank you. Your K-Concierge request ${created.code} is with our desk (${categoryNames}).`,
        "We are researching your options now and will send you a free plan. There is nothing to pay for it.",
        `If you then want us to act on it, the desk fee is about ${formatMoney(quote.totalCents)}. Venue, provider, and product costs are billed at cost and are not included.`,
        "",
        `Follow progress here: ${url}`,
        "",
        "K-Concierge AI desk",
      ].join("\n"),
    });
    await alertOperator(
      `New request ${created.code}${classification.urgency === "URGENT" ? " [URGENT]" : ""}: ${categoryNames} via ${input.contactChannel}`,
    );
  }

  return {
    id: created.id,
    code: created.code,
    publicToken: created.publicToken,
    trackingUrl: url,
    categories: classification.categories,
    urgency: classification.urgency,
    quote,
    tasks: specs.map((spec) => ({ agent: spec.agent, title: spec.title, requiresApproval: spec.requiresApproval })),
  };
}
