import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { agentSetupPrompt } from "@/lib/agent-kit";
import { db } from "@/lib/db";
import { AGENT_META, LANGUAGE_LABEL, formatMoney, parseJson, type AgentCode, type Language, type QuoteLineItem } from "@/lib/domain";
import { automationEnabled, autopilotAutoSend, autopilotEnabled, autopilotModel, pilotMode, trackingUrl } from "@/lib/env";
import { dispatchApproved, reviewApprovals } from "./assistant";
import { buildPlanDraft } from "./briefing";
import { logEvent } from "./lifecycle";
import * as ops from "./operations";
import { forgetStalePlaces, knownPlacesBrief } from "./places";
import { buildAgentPrompt } from "./prompts";

/**
 * Autopilot: runs the agent tickets that need no human on the Claude API, so a
 * request moves from "received" to "free plan sent" (and, after payment and the
 * operator's approval of Pickle's work, on to the final briefing) by itself.
 *
 * What it never does: anything on a ticket that requires approval. Calls,
 * bookings and purchases stay behind the operator's Approve button, and Pickle
 * is an external executor in any case.
 *
 * Every result goes through `submitManualResult`, the same path as a pasted
 * reply, so validation, quotes, status changes and notifications behave exactly
 * as in the manual flow. Without credentials the app works as before.
 */

/** Agents whose tickets Claude can do itself. Pickle places real calls and is not one of them. */
const AUTO_AGENTS: AgentCode[] = ["DUET", "GROK", "MUSE", "DOTS"];
/** Agents that research the live web. */
const WEB_AGENTS: AgentCode[] = ["GROK", "MUSE"];
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const MAX_PAUSE_RESUMES = 5;
const MAX_ROUNDS = 6;

const running = new Set<string>();
let client: Anthropic | null = null;

function anthropic(): Anthropic {
  // Resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
  client ??= new Anthropic();
  return client;
}

type Turn = { text: string; refused: boolean; truncated: boolean };

/** One model turn, resumed while server-side web search pauses it. */
async function ask(system: string, user: string, useWeb: boolean): Promise<Turn> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: user }];
  let response: Anthropic.Beta.BetaMessage | null = null;

  for (let attempt = 0; attempt <= MAX_PAUSE_RESUMES; attempt += 1) {
    response = await anthropic()
      .beta.messages.stream({
        model: autopilotModel(),
        max_tokens: 32000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        ...(useWeb ? { tools: [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: 8 }] } : {}),
        messages,
      })
      .finalMessage();
    // One line per call, so the cost of a request can be read from the server log.
    const usage = response.usage;
    console.log(
      `[autopilot] ${response.model} in=${usage.input_tokens} cached=${usage.cache_read_input_tokens ?? 0} out=${usage.output_tokens} searches=${usage.server_tool_use?.web_search_requests ?? 0} stop=${response.stop_reason}`,
    );
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  if (!response) throw new Error("No response from the model");

  // With web search the answer is the text after the last tool result.
  let text = "";
  for (const block of response.content) {
    if (block.type === "text") text += block.text;
    else if (block.type !== "thinking" && block.type !== "redacted_thinking") text = "";
  }
  return {
    text: text.trim(),
    refused: response.stop_reason === "refusal",
    truncated: response.stop_reason === "max_tokens" || response.stop_reason === "pause_turn",
  };
}

/** The agent's reply as a JSON object string, with any prose around it removed. */
function extractJson(text: string): string | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [text, fenced?.[1] ?? "", text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)];
  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {
      // try the next shape
    }
  }
  return null;
}

function describe(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "Claude API 인증 실패 (키 또는 로그인을 확인하세요)";
  if (error instanceof Anthropic.RateLimitError) return "Claude API 사용량 한도 초과";
  if (error instanceof Anthropic.APIConnectionError) return "Claude API 연결 실패";
  if (error instanceof Anthropic.APIError) return `Claude API 오류 ${error.status ?? ""}: ${error.message}`.slice(0, 300);
  return error instanceof Error ? error.message.slice(0, 300) : "알 수 없는 오류";
}

/** Hands the ticket back to the operator with the reason, leaving the manual flow available. */
async function handBack(taskId: string, agent: string, reason: string) {
  await ops.submitManualResult(
    taskId,
    JSON.stringify({ agent, status: "NEEDS_INPUT", summary: "오토파일럿이 처리하지 못했습니다.", needsOperator: `오토파일럿: ${reason}. 프롬프트를 복사해 직접 실행하거나 다시 시도하세요.` }),
    { actor: "SYSTEM" },
  );
}

async function runTask(requestId: string, taskId: string): Promise<boolean> {
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  const task = request?.tasks.find((candidate) => candidate.id === taskId);
  if (!request || !task) return false;
  const agent = task.agent as AgentCode;

  // Claiming the ticket is the lock: a second run finds it already dispatched and skips it.
  const claimed = await ops.markDispatched(taskId, { actor: "SYSTEM" });
  if (!claimed.ok) return false;

  try {
    const system = [
      agentSetupPrompt(agent),
      "",
      "You are running unattended inside the K-Concierge orchestrator. No human reads this reply before it is parsed.",
      "Reply with exactly one JSON object that follows your output schema, and nothing else: no preamble, no Markdown fence.",
      "If you cannot do the task with what you were given, reply with status NEEDS_INPUT and say what is missing in needsOperator. Never invent venues, phone numbers, prices or availability.",
    ].join("\n");
    // A turn that can search the web never sees who the customer is: a name or a
    // contact handle in the prompt could end up in a search query. Muse's DM reply
    // needs the handle, so that ticket runs without web search instead.
    const useWeb = WEB_AGENTS.includes(agent) && task.type !== "dm_followup";
    const visible = useWeb ? { ...request, customerName: "the customer", contactHandle: "(withheld)" } : request;
    const prompt = buildAgentPrompt({ request: visible, task, siblings: request.tasks, trackingUrl: useWeb ? "(withheld)" : trackingUrl(request.publicToken), now: new Date() });
    const known =
      task.type === "parallel_research"
        ? await knownPlacesBrief({
            tracks: (parseJson<{ researchTracks?: { id: string }[] }>(task.params, {}).researchTracks ?? []).map((track) => track.id),
            location: request.location,
            message: request.message,
          })
        : "";
    const answers = parseJson<{ operatorAnswers?: { question: string; answer: string }[] }>(task.params, {}).operatorAnswers ?? [];
    const answered =
      answers.length > 0
        ? ["## The operator's answers to your earlier questions", "", "Treat these as confirmed facts. Do not ask about them again.", ...answers.map((item) => `- You asked: ${item.question}\n  Operator: ${item.answer}`)].join("\n")
        : "";
    const turn = await ask(system, [prompt, known, answered].filter(Boolean).join("\n\n"), useWeb);

    if (turn.refused) return handBack(taskId, agent, "모델이 이 요청을 거절했습니다").then(() => false);
    if (turn.truncated) return handBack(taskId, agent, "답변이 중간에 끊겼습니다").then(() => false);
    const reply = extractJson(turn.text);
    if (!reply) return handBack(taskId, agent, "답변이 JSON 형식이 아니었습니다").then(() => false);

    const recorded = await ops.submitManualResult(taskId, reply, { actor: agent });
    if (!recorded.ok) {
      await handBack(taskId, agent, `결과를 기록하지 못했습니다 (${recorded.error})`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[autopilot] ${agent} ${taskId} failed`, error);
    await handBack(taskId, agent, describe(error));
    return false;
  }
}

/** Writes the free plan from the finished research, in the customer's language. */
async function writePlan(requestId: string): Promise<string | null> {
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  if (!request) return null;
  const research = request.tasks
    .filter((task) => task.stage === 1 && task.status === "DONE")
    .map((task) => ({ agent: AGENT_META[task.agent as AgentCode]?.name ?? task.agent, summary: task.resultSummary, result: parseJson<unknown>(task.result, null) }));
  if (research.length === 0) return null;
  const next = request.tasks.filter((task) => task.stage === 2 && task.status !== "CANCELLED").map((task) => task.title);
  const lines = parseJson<QuoteLineItem[]>(request.quoteLineItems, []);
  const language = LANGUAGE_LABEL[request.language as Language] ?? "English";

  const system = [
    "You write the free plan a K-Concierge customer receives before paying anything. K-Concierge is a concierge desk in Korea that makes Korean phone calls and bookings for foreign visitors.",
    "",
    "The plan is the customer's reason to trust the desk, so it must be useful on its own: the concrete options the research found, with the details that help them choose (name, area, why it fits, price range, how booking works), and a recommendation.",
    pilotMode()
      ? "Then say what the desk will do if they go ahead. The desk is running a free pilot: there is no desk fee now, so do not ask for payment or state a fee as owed. Nothing has been booked or called yet; say so plainly. They go ahead by pressing the go-ahead button on their request page."
      : "Then say what the desk will do if they go ahead, and what the desk fee is. Paying is optional and nothing has been booked or called yet; say so plainly.",
    "If the desk needs something from the customer before booking (a phone number for the venue, allergies, a fallback time), list it in at most four short questions and say they can answer in the message box on their request page or by replying to the email.",
    "",
    "Use only facts present in the research. If the research found nothing usable for part of the request, say that the desk will confirm it by phone; never fill the gap with invented names, numbers, prices or availability.",
    `Write in ${language}, as a plain-text message: short paragraphs and simple dash lists, no Markdown headings, bold or tables. Address the customer by first name, sign as "${request.language === "ko" ? "K-Concierge AI 데스크" : "K-Concierge AI desk"}", and keep it under 350 words. Reply with the message only.`,
  ].join("\n");
  const user = JSON.stringify(
    {
      customerFirstName: request.customerName.trim().split(/\s+/)[0],
      requestCode: request.code,
      customerRequest: request.message,
      research,
      whatTheDeskWouldDoNext: next,
      deskFee: { total: formatMoney(request.quoteAmountCents, request.quoteCurrency), lines: lines.map((line) => `${line.label}: ${formatMoney(line.amountCents, request.quoteCurrency)}`) },
    },
    null,
    2,
  );

  try {
    const turn = await ask(system, user, false);
    if (!turn.refused && !turn.truncated && turn.text.length > 80) return turn.text.slice(0, 7900);
  } catch (error) {
    console.error(`[autopilot] plan for ${request.code} failed`, error);
  }
  // The template is thinner but always available.
  return buildPlanDraft(request, request.tasks);
}

export type AutopilotReport = { ran: number; failed: number; planSent: boolean; briefingSent: boolean; approved: number; handedOff: number; skipped?: string };

/**
 * Advances one request as far as it can go without a human. Safe to call at any
 * time and from several places: tickets are claimed one by one, and a request
 * already being advanced in this process is skipped.
 */
export async function runAutopilot(requestId: string): Promise<AutopilotReport> {
  const report: AutopilotReport = { ran: 0, failed: 0, planSent: false, briefingSent: false, approved: 0, handedOff: 0 };
  if (!automationEnabled()) return { ...report, skipped: "disabled" };
  if (running.has(requestId)) return { ...report, skipped: "already running" };
  running.add(requestId);

  try {
    for (let round = 0; autopilotEnabled() && round < MAX_ROUNDS; round += 1) {
      const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
      if (!request || request.status === "CANCELLED" || request.status === "CLOSED") break;
      const paid = request.paymentStatus === "PAID";
      const live = request.tasks.filter((task) => task.status !== "CANCELLED");

      // A ticket may start once every earlier stage is finished. Stage 1 is the
      // free part; everything after it waits for payment.
      const ready = live.filter(
        (task) =>
          task.status === "QUEUED" &&
          !task.requiresApproval &&
          AUTO_AGENTS.includes(task.agent as AgentCode) &&
          (task.stage === 1 || paid) &&
          live.every((other) => other.stage >= task.stage || other.status === "DONE"),
      );
      if (ready.length === 0) break;

      const outcomes = await Promise.all(ready.map((task) => runTask(requestId, task.id)));
      report.ran += outcomes.filter(Boolean).length;
      report.failed += outcomes.filter((ok) => !ok).length;
      if (outcomes.every((ok) => !ok)) break;
    }

    // The assistant's review of tickets waiting for approval, then the hand-off of
    // whatever is approved, by the assistant or by the operator.
    if (autopilotEnabled()) report.approved = await reviewApprovals(requestId, async (system, user) => (await ask(system, user, false)).text);
    report.handedOff = await dispatchApproved(requestId);

    // Free plan: once the research is in and the customer has not paid or been sent one.
    const afterWork = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
    if (autopilotEnabled() && afterWork && !["CANCELLED", "CLOSED"].includes(afterWork.status)) {
      const stageOne = afterWork.tasks.filter((task) => task.stage === 1 && task.status !== "CANCELLED");
      const researchDone = stageOne.length > 0 && stageOne.every((task) => task.status === "DONE");
      if (researchDone && !afterWork.planSentAt && afterWork.paymentStatus !== "PAID") {
        const plan = afterWork.planDraft?.trim() || (await writePlan(requestId));
        if (plan) {
          await ops.savePlan(requestId, plan);
          await logEvent({ requestId, type: "PLAN_DRAFTED", actor: "SYSTEM", message: "오토파일럿이 무료 플랜 초안을 작성했습니다." });
          if (autopilotAutoSend()) {
            const sent = await ops.sendQuote(requestId, { actor: "SYSTEM" });
            report.planSent = sent.ok;
          }
        }
      }

      // Final briefing: Duet's QA ticket has put the request in Review with a draft.
      // It goes out by itself only when Duet's final QA has passed; otherwise the operator reviews it.
      const fresh = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
      const qaPassed =
        fresh?.tasks.some((task) => {
          if (task.agent !== "DUET" || task.stage < 3 || task.status !== "DONE") return false;
          // openItems are notes for the desk (record keeping, reminders to set) and do not hold the briefing; issues do.
          const result = parseJson<{ qa?: { passed?: boolean; issues?: unknown[] } }>(task.result, {});
          return result.qa?.passed === true && (result.qa.issues?.length ?? 0) === 0;
        }) ?? false;
      if (fresh?.status === "REVIEW" && qaPassed && fresh.briefingDraft?.trim() && fresh.briefingStatus !== "SENT" && autopilotAutoSend()) {
        const sent = await ops.sendBriefing(requestId, { actor: "SYSTEM" });
        report.briefingSent = sent.ok;
      }
    }
  } catch (error) {
    console.error(`[autopilot] request ${requestId} failed`, error);
    await logEvent({ requestId, type: "AUTOPILOT_ERROR", actor: "SYSTEM", message: `오토파일럿 오류: ${describe(error)}` }).catch(() => {});
  } finally {
    running.delete(requestId);
  }
  return report;
}

/** Picks up every open request that has work waiting. For a cron job or a manual sweep. */
export async function runAutopilotSweep(limit = 10): Promise<{ requests: number; ran: number; failed: number }> {
  await forgetStalePlaces();
  if (!automationEnabled()) return { requests: 0, ran: 0, failed: 0 };
  const open = await db.request.findMany({
    where: {
      status: { in: ["PLANNED", "QUOTED", "PAID", "IN_PROGRESS", "REVIEW"] },
      tasks: { some: { OR: [{ status: "QUEUED", requiresApproval: false, agent: { in: AUTO_AGENTS } }, { status: "NEEDS_APPROVAL", needsOperator: null }, { agent: "PICKLE", status: "DISPATCHED" }] } },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  let ran = 0;
  let failed = 0;
  for (const { id } of open) {
    const report = await runAutopilot(id);
    ran += report.ran;
    failed += report.failed;
  }
  return { requests: open.length, ran, failed };
}

