import { z } from "zod";
import { AGENTS, CATEGORIES, CONTACT_CHANNELS, CURRENCIES, LANGUAGES, PLANS } from "@/lib/domain";

/** Request and webhook payload schemas. Shared by API routes, server actions, and tests. */

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the 24-hour format HH:mm");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9 ()\-]{6,19}$/;
const INSTAGRAM_RE = /^@?[A-Za-z0-9._]{1,30}$/;

/** Empty strings from HTML forms mean "not provided". */
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);

export const requestInputSchema = z
  .object({
    customerName: z.string().trim().min(1, "Please tell us your name").max(80),
    contactChannel: z.enum(CONTACT_CHANNELS),
    contactHandle: z.string().trim().min(2, "Please add a contact").max(120),
    language: z.enum(LANGUAGES).default("en"),
    message: z.string().trim().min(10, "Please describe your request in a sentence or two").max(4000),
    category: z.preprocess(blankToNull, z.enum(CATEGORIES).nullish()),
    serviceDate: z.preprocess(blankToNull, dateString.nullish()),
    serviceTime: z.preprocess(blankToNull, timeString.nullish()),
    serviceDateEnd: z.preprocess(blankToNull, dateString.nullish()),
    partySize: z.preprocess(blankToNull, z.coerce.number().int().min(1).max(200).nullish()),
    budgetAmount: z.preprocess(blankToNull, z.coerce.number().int().min(0).max(1_000_000_000).nullish()),
    budgetCurrency: z.preprocess(blankToNull, z.enum(CURRENCIES).nullish()),
    location: z.preprocess(blankToNull, z.string().trim().max(120).nullish()),
    plan: z.enum(PLANS).default("PAY_PER_TASK"),
    /** The customer ticked the privacy consent box. Required on the public forms (see `webRequestSchema`). */
    privacyConsent: z.boolean().optional(),
    /** Honeypot. Real visitors never see or fill this field. */
    website: z.string().max(200).optional(),
  })
  .superRefine((value, ctx) => {
    const handle = value.contactHandle;
    if (value.contactChannel === "EMAIL" && !EMAIL_RE.test(handle)) {
      ctx.addIssue({ code: "custom", path: ["contactHandle"], message: "Enter a valid email address" });
    }
    if (value.contactChannel === "WHATSAPP" && !PHONE_RE.test(handle)) {
      ctx.addIssue({
        code: "custom",
        path: ["contactHandle"],
        message: "Enter your WhatsApp number with country code, e.g. +1 415 555 0100",
      });
    }
    if (value.contactChannel === "INSTAGRAM" && !INSTAGRAM_RE.test(handle)) {
      ctx.addIssue({ code: "custom", path: ["contactHandle"], message: "Enter your Instagram handle, e.g. @yourname" });
    }
    if (value.serviceDate && value.serviceDateEnd && value.serviceDateEnd < value.serviceDate) {
      ctx.addIssue({ code: "custom", path: ["serviceDateEnd"], message: "The end date is before the start date" });
    }
    if (value.serviceTime && !value.serviceDate) {
      ctx.addIssue({ code: "custom", path: ["serviceDate"], message: "Add a date for this time" });
    }
  });

export type RequestInput = z.infer<typeof requestInputSchema>;

/**
 * What the public web forms and `POST /api/requests` accept: the same request,
 * plus the customer's consent to the privacy notice. Requests created by the
 * operator, the seed, or the DM webhook use `requestInputSchema`, where consent
 * is gathered in the conversation instead.
 */
export const webRequestSchema = requestInputSchema.refine((value) => value.privacyConsent === true, {
  path: ["privacyConsent"],
  message: "Please agree to the privacy notice to send your request.",
});

export const agentWebhookSchema = z.object({
  taskId: z.string().min(1).max(64),
  agent: z.enum(AGENTS),
  status: z.enum(["IN_PROGRESS", "DONE", "NEEDS_INPUT", "FAILED"]),
  summary: z.string().trim().max(500).optional(),
  result: z.record(z.string(), z.unknown()).nullish(),
  needsOperator: z.string().trim().max(2000).nullish(),
  idempotencyKey: z.string().min(1).max(200).optional(),
});

export type AgentWebhookInput = z.infer<typeof agentWebhookSchema>;

export const quoteLineItemsSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(120),
      amountCents: z.number().int().min(0).max(10_000_000),
    }),
  )
  .min(1)
  .max(12);

/** A quote proposed by Duet is accepted only if its lines add up to its total. */
export const duetQuoteSchema = z
  .object({
    currency: z.literal("USD"),
    totalCents: z.number().int().min(0).max(10_000_000),
    lineItems: quoteLineItemsSchema,
  })
  .refine((quote) => quote.lineItems.reduce((sum, item) => sum + item.amountCents, 0) === quote.totalCents, {
    message: "Line items do not add up to the total",
  });

export const dmInboundSchema = z.object({
  platform: z.enum(["INSTAGRAM", "THREADS"]),
  handle: z.string().trim().regex(INSTAGRAM_RE, "Invalid handle"),
  name: z.string().trim().max(80).optional(),
  text: z.string().trim().min(1).max(4000),
  language: z.enum(LANGUAGES).optional(),
  messageId: z.string().min(1).max(200).optional(),
});

/** Flattens a zod error into `{ field: message }` for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
