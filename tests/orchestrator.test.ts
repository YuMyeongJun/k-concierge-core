import { readFileSync } from "node:fs";
import { operatorGuide, type GuideTask } from "@/lib/operator-guide";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { AGENT_META, type AgentCode } from "@/lib/domain";
import { classifyRequest } from "@/lib/orchestrator/classifier";
import { planTasks, type PlanInput } from "@/lib/orchestrator/planner";
import { buildQuote, sumLineItems } from "@/lib/orchestrator/pricing";
import { buildAgentInput, buildAgentPrompt, type PromptRequest, type PromptTask } from "@/lib/orchestrator/prompts";
import { canMoveRequest, canMoveTask, deriveRequestStatus } from "@/lib/orchestrator/state-machine";

const NOW = new Date("2026-12-21T03:00:00Z");

describe("classifier", () => {
  it("finds dining and business in the Gangnam scenario", () => {
    const result = classifyRequest({
      message: "Please book a fine dining restaurant in Gangnam for 4 and arrange a Korean-English interpreter for a business meeting.",
    });
    expect(result.categories).toEqual(expect.arrayContaining(["DINING", "BUSINESS"]));
    expect(result.urgency).toBe("NORMAL");
  });

  it("reads Japanese, Chinese and Korean requests", () => {
    expect(classifyRequest({ message: "江南のレストランを予約してください" }).categories).toContain("DINING");
    expect(classifyRequest({ message: "请帮我预约皮肤科医院" }).categories).toContain("MEDICAL_BEAUTY");
    expect(classifyRequest({ message: "비즈니스 미팅 통역이 필요합니다" }).categories).toContain("BUSINESS");
  });

  it("marks an emergency as urgent", () => {
    const result = classifyRequest({ message: "I lost my passport and need help right now, this is urgent" });
    expect(result.categories).toContain("EMERGENCY");
    expect(result.urgency).toBe("URGENT");
  });

  it("falls back to general and always honours the customer's own pick", () => {
    expect(classifyRequest({ message: "hello there" }).categories).toEqual(["GENERAL"]);
    expect(classifyRequest({ message: "hello there", hint: "SHOPPING" }).categories).toContain("SHOPPING");
  });

  it("treats a service date within a day as urgent", () => {
    const soon = new Date(NOW.getTime() + 6 * 60 * 60 * 1000);
    expect(classifyRequest({ message: "dinner reservation", serviceDate: soon, now: NOW }).urgency).toBe("URGENT");
  });
});

const basePlan: PlanInput = {
  categories: ["DINING", "BUSINESS"],
  signals: [],
  urgency: "NORMAL",
  plan: "PAY_PER_TASK",
  contactChannel: "WHATSAPP",
  source: "WEB",
  hasServiceDate: true,
};

describe("planner", () => {
  it("creates tickets for all five agents in the Gangnam scenario", () => {
    const tasks = planTasks(basePlan);
    expect(new Set(tasks.map((task) => task.agent))).toEqual(new Set(["DUET", "GROK", "MUSE", "PICKLE", "DOTS"]));
    expect(tasks.filter((task) => task.agent === "PICKLE")).toHaveLength(2);
  });

  it("gates every Pickle ticket behind operator approval", () => {
    for (const categories of [["DINING"], ["MEDICAL_BEAUTY"], ["SHOPPING"], ["EMERGENCY"], ["BUSINESS"]] as const) {
      const pickle = planTasks({ ...basePlan, categories: [...categories] }).filter((task) => task.agent === "PICKLE");
      expect(pickle.length).toBeGreaterThan(0);
      expect(pickle.every((task) => task.requiresApproval)).toBe(true);
    }
  });

  it("does not hold an emergency call for payment", () => {
    const pickle = planTasks({ ...basePlan, categories: ["EMERGENCY"], urgency: "URGENT" }).filter((task) => task.agent === "PICKLE");
    expect(pickle.every((task) => !task.requiresPayment)).toBe(true);
  });

  it("does not book transport for an emergency that merely mentions a taxi", () => {
    const tasks = planTasks({ ...basePlan, categories: ["EMERGENCY"], signals: ["transport"], urgency: "URGENT" });
    expect(tasks.filter((task) => task.agent === "PICKLE").map((task) => task.type)).toEqual(["urgent_call"]);
  });

  it("opens and closes with Duet", () => {
    const duet = planTasks(basePlan).filter((task) => task.agent === "DUET").map((task) => task.type);
    expect(duet).toEqual(["intake_quote", "final_qa_briefing"]);
  });

  it("adds a DM follow-up for Instagram customers and skips Dots when there is nothing to watch", () => {
    const tasks = planTasks({ ...basePlan, categories: ["GENERAL"], contactChannel: "INSTAGRAM", hasServiceDate: false });
    expect(tasks.some((task) => task.agent === "MUSE" && task.type === "dm_followup")).toBe(true);
    expect(tasks.some((task) => task.agent === "DOTS")).toBe(false);
  });

  it("has Dots watch a booking even when the customer gave no date", () => {
    const tasks = planTasks({ ...basePlan, categories: ["MEDICAL_BEAUTY"], hasServiceDate: false });
    expect(tasks.some((task) => task.agent === "DOTS" && task.type === "stay_monitor")).toBe(true);
  });

  it("does not read a business trip as a request for an interpreter", () => {
    const result = classifyRequest({
      message: "I am in Seoul on a business trip. Please book a dermatology clinic in Gangnam for a laser consultation.",
    });
    expect(result.categories).toEqual(["MEDICAL_BEAUTY"]);
  });
});

describe("pricing", () => {
  it("line items add up to the total", () => {
    const quote = buildQuote({ categories: ["DINING", "BUSINESS"], plan: "PAY_PER_TASK", urgency: "URGENT" });
    expect(sumLineItems(quote.lineItems)).toBe(quote.totalCents);
    expect(quote.totalCents).toBeGreaterThan(0);
  });
});

describe("state machine", () => {
  it("allows the forward path and blocks skipping payment or reopening", () => {
    expect(canMoveRequest("PLANNED", "QUOTED")).toBe(true);
    expect(canMoveRequest("REVIEW", "DELIVERED")).toBe(true);
    expect(canMoveRequest("PLANNED", "DELIVERED")).toBe(false);
    expect(canMoveRequest("CANCELLED", "IN_PROGRESS")).toBe(false);
  });

  it("only lets a sensitive ticket leave approval through dispatch or cancel", () => {
    expect(canMoveTask("NEEDS_APPROVAL", "DISPATCHED")).toBe(true);
    expect(canMoveTask("NEEDS_APPROVAL", "DONE")).toBe(false);
    expect(canMoveTask("DONE", "QUEUED")).toBe(false);
  });

  it("moves a request to review once plan and execution tickets are done", () => {
    const tasks = [
      { stage: 1, status: "DONE" },
      { stage: 2, status: "DONE" },
      { stage: 3, status: "QUEUED" },
    ] as Parameters<typeof deriveRequestStatus>[1];
    expect(deriveRequestStatus("IN_PROGRESS", tasks)).toBe("REVIEW");
    expect(deriveRequestStatus("DELIVERED", tasks)).toBeNull();
  });
});

describe("agent prompts", () => {
  const request: PromptRequest = {
    code: "KC-261221-TEST",
    customerName: "James Carter",
    contactChannel: "WHATSAPP",
    contactHandle: "+1 415 555 0100",
    language: "en",
    message: "Book a fine dining restaurant in Gangnam for 4 and an interpreter for a meeting.",
    categories: JSON.stringify(["DINING", "BUSINESS"]),
    urgency: "NORMAL",
    serviceDate: new Date("2026-12-30T10:00:00Z"),
    serviceHasTime: true,
    serviceDateEnd: null,
    partySize: 4,
    budgetAmount: 800,
    budgetCurrency: "USD",
    location: "Gangnam, Seoul",
    plan: "PAY_PER_TASK",
    quoteAmountCents: 5800,
    quoteLineItems: "[]",
  };
  const classification = classifyRequest({ message: request.message });
  const specs = planTasks({ ...basePlan, categories: classification.categories, signals: classification.signals });
  const tasks: PromptTask[] = specs.map((spec, index) => ({
    id: `task_${index}`,
    agent: spec.agent,
    type: spec.type,
    status: spec.requiresApproval ? "NEEDS_APPROVAL" : "QUEUED",
    priority: spec.priority,
    approvedAt: null,
    params: JSON.stringify(spec.params),
    result: null,
    resultSummary: null,
  }));
  const ajv = new Ajv2020({ strict: false, allErrors: true });

  it.each(tasks.map((task) => [`${task.agent} ${task.type}`, task] as const))("%s input matches its published schema", (_name, task) => {
    const dir = AGENT_META[task.agent as AgentCode].dir;
    const schema = JSON.parse(readFileSync(join(process.cwd(), "agents", dir, "io-schema.json"), "utf8"));
    const validate = ajv.compile({ ...schema.$defs.input, $defs: schema.$defs });
    const input = buildAgentInput({ request, task, siblings: tasks, trackingUrl: "https://example.com/r/x", now: NOW });
    const valid = validate(input);
    expect(validate.errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  it("keeps the customer's contact details away from the research agent", () => {
    const grok = tasks.find((task) => task.agent === "GROK")!;
    const prompt = buildAgentPrompt({ request, task: grok, siblings: tasks, trackingUrl: "https://example.com/r/x", now: NOW });
    expect(prompt).not.toContain("+1 415 555 0100");
    expect(prompt).not.toContain("James Carter");
  });

  it("gives each Pickle ticket the venue from its own research track", () => {
    const researched = tasks.map((task) =>
      task.agent === "GROK"
        ? {
            ...task,
            status: "DONE",
            resultSummary: "Options found.",
            result: JSON.stringify({
              tracks: [
                { id: "dining", findings: [{ name: "Sample Restaurant", phone: "02-000-0001" }] },
                { id: "business", findings: [{ name: "Sample Interpreters", phone: "02-000-0002" }] },
              ],
            }),
          }
        : task,
    );
    const targetOf = (category: string) => {
      const task = researched.find((candidate) => candidate.agent === "PICKLE" && candidate.params.includes(`"category":"${category}"`))!;
      const input = buildAgentInput({ request, task, siblings: researched, trackingUrl: "https://example.com/r/x", now: NOW });
      return (input.params as { target: { name: string | null } }).target.name;
    };
    expect(targetOf("DINING")).toBe("Sample Restaurant");
    expect(targetOf("BUSINESS")).toBe("Sample Interpreters");
  });

  it("tells Pickle not to act before approval, and never leaks the webhook secret", () => {
    const pickle = tasks.find((task) => task.agent === "PICKLE")!;
    const prompt = buildAgentPrompt({ request, task: pickle, siblings: tasks, trackingUrl: "https://example.com/r/x", now: NOW });
    expect(prompt).toContain("승인 전");
    expect(prompt).not.toContain(process.env.AGENT_WEBHOOK_SECRET ?? "local-dev-webhook-secret");
  });
});

describe("operator guide", () => {
  const base = { status: "PLANNED", paid: false, planSent: false, hasPlanDraft: false, briefingSent: false, unsentMessages: 0, autopilot: false, autoSend: true };
  const task = (over: Partial<GuideTask>): GuideTask => ({ id: "t1", agent: "GROK", stage: 1, status: "QUEUED", requiresApproval: false, title: "x", ...over });

  it("walks one request through the six steps", () => {
    const research = [task({})];
    expect(operatorGuide({ ...base, tasks: research })).toMatchObject({ step: 0, kind: "do" });
    expect(operatorGuide({ ...base, autopilot: true, tasks: research })).toMatchObject({ step: 0, kind: "wait" });
    const done = [task({ status: "DONE" }), task({ id: "t2", agent: "PICKLE", stage: 2, status: "NEEDS_APPROVAL", requiresApproval: true })];
    expect(operatorGuide({ ...base, hasPlanDraft: true, tasks: done })).toMatchObject({ step: 1, kind: "do", anchor: "section-plan" });
    expect(operatorGuide({ ...base, status: "QUOTED", planSent: true, tasks: done })).toMatchObject({ step: 2, kind: "wait" });
    expect(operatorGuide({ ...base, status: "PAID", planSent: true, paid: true, tasks: done })).toMatchObject({ step: 3, kind: "do", anchor: "task-t2" });
    const executed = [task({ status: "DONE" }), task({ id: "t2", agent: "PICKLE", stage: 2, status: "DONE" })];
    expect(operatorGuide({ ...base, status: "REVIEW", planSent: true, paid: true, tasks: executed })).toMatchObject({ step: 4, kind: "do", anchor: "section-briefing" });
    expect(operatorGuide({ ...base, status: "DELIVERED", planSent: true, paid: true, briefingSent: true, tasks: executed })).toMatchObject({ step: 5, kind: "done" });
  });

  it("puts an unsent customer message and a stuck ticket ahead of waiting", () => {
    const done = [task({ status: "DONE" })];
    expect(operatorGuide({ ...base, status: "QUOTED", planSent: true, unsentMessages: 2, tasks: done })).toMatchObject({ step: 2, kind: "do", anchor: "section-messages" });
    expect(operatorGuide({ ...base, autopilot: true, tasks: [task({ status: "NEEDS_INPUT" })] })).toMatchObject({ step: 0, kind: "do", anchor: "task-t1" });
  });
});

describe("pilot scope", () => {
  it("reads a Korean restaurant request as dining", async () => {
    const { classifyRequest } = await import("@/lib/orchestrator/classifier");
    expect(classifyRequest({ message: "강남역 근처에서 부모님 모시고 갈 한정식집 4명 예약 부탁드려요" }).categories).toEqual(["DINING"]);
    expect(classifyRequest({ message: "강남 피부과 예약해 주세요" }).categories).not.toContain("DINING");
  });
});

describe("plan venues", () => {
  it("gives the customer facts and links, not the researcher's notes", async () => {
    const { planVenues } = await import("@/lib/orchestrator/plan-venues");
    const result = JSON.stringify({
      tracks: [{ id: "dining", findings: [{ name: "월가갈비 서울시청본점", nameEn: "Wallga Galbi", address: "서울특별시 중구 세종대로18길 22 1층 (259 m from City Hall Station)", url: "https://example.com/wallga", priceMinKrw: 20000, priceMaxKrw: 40000, priceBasis: "per person, not verified", bookingChannel: "CatchTable online booking: did not check whether it needs a Korean phone number", confidence: "HIGH" }] }],
    });
    const [venue] = planVenues([{ type: "parallel_research", status: "DONE", result }]);
    expect(venue.address).toBe("서울특별시 중구 세종대로18길 22 1층");
    expect(venue.price).toBe("20,000 KRW – 40,000 KRW");
    expect(venue.booking).toBe("CatchTable");
    expect(venue.naverMap).toContain("map.naver.com/p/search/");
    expect(venue.url).toBe("https://example.com/wallga");
    expect(planVenues([{ type: "parallel_research", status: "QUEUED", result }])).toEqual([]);
  });
});
