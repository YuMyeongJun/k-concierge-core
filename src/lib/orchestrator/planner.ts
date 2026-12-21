import type { AgentCode, Category, ContactChannel, Plan, RequestSource, Urgency } from "@/lib/domain";
import type { Signal } from "./classifier";

/**
 * The orchestration router: turns a classified request into the work tickets
 * each agent receives. Pure function, so the routing matrix is unit-tested and
 * the same input always yields the same queue.
 */

export type ResearchTrack = { id: string; question: string; deliverable: string };

export type TaskSpec = {
  agent: AgentCode;
  type: string;
  title: string;
  /** 1 plan and research, 2 execution, 3 QA and briefing, 4 stay monitoring */
  stage: 1 | 2 | 3 | 4;
  priority: Urgency;
  /** Sensitive work (a phone call, a booking, a payment) waits for the operator's Approve & Dispatch. */
  requiresApproval: boolean;
  /** Execution that should not start before the customer has paid. */
  requiresPayment: boolean;
  params: Record<string, unknown>;
};

export type PlanInput = {
  categories: Category[];
  signals: Signal[];
  urgency: Urgency;
  plan: Plan;
  contactChannel: ContactChannel;
  source: RequestSource;
  hasServiceDate: boolean;
};

const RESEARCH_TRACKS: Record<Category, ResearchTrack> = {
  DINING: {
    id: "dining",
    question: "Which restaurants match the cuisine, area, date, party size, and budget in this request?",
    deliverable: "Up to 3 bookable options with phone, address, price per person, booking channel, and a backup.",
  },
  MEDICAL_BEAUTY: {
    id: "clinic-beauty",
    question: "Which clinics or salons offer the requested service with support for foreign visitors?",
    deliverable: "Up to 3 providers with phone, address, consultation or service price range, language support, and booking lead time.",
  },
  BUSINESS: {
    id: "business",
    question: "Who can interpret or host this meeting for the stated language pair, sector, date, and duration?",
    deliverable: "Up to 3 interpreters or agencies with rate, minimum booking, sector experience, and a meeting-room option if one is needed.",
  },
  SHOPPING: {
    id: "price-compare",
    question: "Where can the requested items be bought, and what is the total price including delivery from each seller?",
    deliverable: "A price comparison across up to 3 sellers with stock status, delivery time, return policy, and overseas shipping.",
  },
  EMERGENCY: {
    id: "urgent",
    question: "What is the nearest place or service that can resolve this problem right now?",
    deliverable: "The nearest open option with phone, address, hours today, and what the customer must bring.",
  },
  GENERAL: {
    id: "general",
    question: "What are the best available options in Korea for what the customer asked?",
    deliverable: "Up to 3 options with contact details, price, and how to book.",
  },
};

const SIGNAL_TRACKS: Record<Signal, ResearchTrack> = {
  transport: {
    id: "transport",
    question: "What is the best way to make the journey in this request on the stated date?",
    deliverable: "Route, departure and arrival times, duration, fare, where to buy, and how early it sells out.",
  },
  stay: {
    id: "stay",
    question: "Which stays match the area, dates, party size, and budget?",
    deliverable: "Up to 3 stays with nightly rate, location, cancellation terms, and booking link.",
  },
};

const PICKLE_TASKS: Partial<Record<Category, { type: string; title: string; fallbackOptions: string[] }>> = {
  DINING: {
    type: "phone_reservation",
    title: "Call the restaurant and secure the table",
    fallbackOptions: ["Same day, up to 60 minutes earlier or later", "Counter or hall seating if no private room"],
  },
  MEDICAL_BEAUTY: {
    type: "phone_reservation",
    title: "Call the clinic or salon and book the appointment",
    fallbackOptions: ["Same day, any time slot", "The following day"],
  },
  BUSINESS: {
    type: "phone_reservation",
    title: "Call to confirm the interpreter and meeting logistics",
    fallbackOptions: ["Second-choice interpreter from the shortlist"],
  },
  SHOPPING: {
    type: "purchase_proxy",
    title: "Place the order and arrange delivery",
    fallbackOptions: ["Second-cheapest seller if the first is out of stock"],
  },
  EMERGENCY: {
    type: "urgent_call",
    title: "Urgent call on the customer's behalf",
    fallbackOptions: [],
  },
};

const SOURCING_BRIEFS: Partial<Record<Category | Signal, string>> = {
  BUSINESS: "Business interpreters and, if needed, a meeting venue for the date and language pair in the request.",
  SHOPPING: "Shops or brand partners that stock the requested items and can deliver within the customer's stay.",
  stay: "Stays that match the area, dates, party size, and budget in the request.",
};

export function planTasks(input: PlanInput): TaskSpec[] {
  const { categories, signals, urgency } = input;
  const specs: TaskSpec[] = [];
  const base = { priority: urgency, requiresApproval: false, requiresPayment: false } as const;

  // Stage 1 — Duet reads the request and prices it.
  specs.push({
    ...base,
    agent: "DUET",
    type: "intake_quote",
    title: "Analyze the request, draft the itinerary, confirm the quote",
    stage: 1,
    params: {},
  });

  // Stage 1 — Grok researches every category in parallel, one track each.
  const tracks: ResearchTrack[] = [
    ...categories.map((category) => RESEARCH_TRACKS[category]),
    ...signals.map((signal) => SIGNAL_TRACKS[signal]),
  ];
  specs.push({
    ...base,
    agent: "GROK",
    type: "parallel_research",
    title: `Parallel research: ${tracks.map((track) => track.id).join(", ")}`,
    stage: 1,
    params: { researchTracks: tracks, maxOptions: 3 },
  });

  // Stage 1 — customers who came in by DM get an acknowledgement in the same thread.
  const cameByDm = input.source === "INSTAGRAM_DM" || input.source === "THREADS_DM";
  if (input.contactChannel === "INSTAGRAM" || cameByDm) {
    specs.push({
      ...base,
      agent: "MUSE",
      type: "dm_followup",
      title: "Reply in the customer's DM thread with the tracking link",
      stage: 1,
      params: { platform: input.source === "THREADS_DM" ? "THREADS" : "INSTAGRAM", sendMode: "draft" },
    });
  }

  // Stage 1 — Muse sources partners where the request needs a provider, not just a booking.
  const sourcingBriefs = [...categories, ...signals]
    .map((key) => SOURCING_BRIEFS[key])
    .filter((brief): brief is string => Boolean(brief));
  if (sourcingBriefs.length > 0) {
    specs.push({
      ...base,
      agent: "MUSE",
      type: "partner_sourcing",
      title: "Source partner options",
      stage: 1,
      params: { sourcingBrief: sourcingBriefs.join(" "), sendMode: "draft" },
    });
  }

  // Stage 2 — Pickle executes. Every Pickle ticket waits for Approve & Dispatch.
  for (const category of categories) {
    const template = PICKLE_TASKS[category];
    if (!template) continue;
    specs.push({
      agent: "PICKLE",
      type: template.type,
      title: template.title,
      stage: 2,
      priority: category === "EMERGENCY" ? "URGENT" : urgency,
      requiresApproval: true,
      // An emergency is handled first and settled afterwards.
      requiresPayment: category !== "EMERGENCY",
      params: { category, fallbackOptions: template.fallbackOptions, spendLimitKrw: 0 },
    });
  }
  // "I lost my wallet in a taxi" mentions transport without asking for a ticket; an emergency gets the call only.
  if (signals.includes("transport") && !categories.includes("EMERGENCY")) {
    specs.push({
      agent: "PICKLE",
      type: "web_booking",
      title: "Book the transport on the Korean booking site",
      stage: 2,
      priority: urgency,
      requiresApproval: true,
      requiresPayment: true,
      params: { category: "GENERAL", fallbackOptions: ["Next departure on the same day"], spendLimitKrw: 0 },
    });
  }

  // Stage 3 — Duet checks everyone's work and writes the customer briefing.
  specs.push({
    ...base,
    agent: "DUET",
    type: "final_qa_briefing",
    title: "Final QA and customer briefing",
    stage: 3,
    params: {},
  });

  // Stage 4 — Dots watches anything with a date, every VIP stay, and every booking Pickle makes:
  // a reservation ends up with a date and a deadline even when the customer did not fill one in.
  const hasBooking = specs.some((spec) => spec.agent === "PICKLE" && spec.type !== "urgent_call");
  if (input.hasServiceDate || input.plan !== "PAY_PER_TASK" || hasBooking) {
    specs.push({
      ...base,
      agent: "DOTS",
      type: "stay_monitor",
      title: "Reminders and change tracking for the stay",
      stage: 4,
      params: {},
    });
  }

  return specs;
}
