import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/domain";
import { appUrl, assistantApproves, executorDispatchSecret, executorDispatchUrl, trackingUrl } from "@/lib/env";
import { alertOperator } from "@/lib/notify";
import { logEvent } from "./lifecycle";
import * as ops from "./operations";
import { buildAgentPrompt } from "./prompts";

/**
 * The AI assistant: does the operator's two remaining chores.
 *
 * 1. Approval. It may release a Pickle ticket only when hard rules hold (paid,
 *    a restaurant phone reservation with a date and party size from the form,
 *    no spending authority, a business phone number that came from the dining
 *    research, no phone number typed by the customer, never retried, and under
 *    the daily cap for that customer) AND a model review finds nothing unusual.
 *    The request text and the research are untrusted input, which is why these
 *    are rules and not left to the model. The rules are
 *    code, so the model can veto an approval but can never grant one the rules
 *    refuse. Everything else is handed to the human with the reason.
 * 2. Hand-off. An approved instruction is POSTed to EXECUTOR_DISPATCH_URL, so
 *    nobody copies and pastes it. This also applies to the operator's approvals.
 */

const AUTO_APPROVABLE_TYPES = ["phone_reservation"];
const AUTO_APPROVABLE_CATEGORY = "DINING";
const RESEARCH_TRACK = "dining";
const DAILY_CAP_PER_CUSTOMER = 2;

/** A Korean business line: area codes, 050x relay numbers, 070, 15xx/16xx/18xx. Mobile numbers are a person, so a human decides. */
function isBusinessLine(phone: string): boolean {
  const digits = phone.replace(/^\s*\+82[\s-]*/, "0").replace(/\D/g, "");
  return /^(02\d{7,8}|0[3-6]\d{8,9}|050\d{8,9}|070\d{7,8}|1[568]\d{6})$/.test(digits);
}

/** Seven or more digits in a row, allowing separators: the customer wrote a phone number. */
function mentionsPhoneNumber(message: string): boolean {
  return /(?:\+\d|0)(?:[\s().-]?\d){7,}/.test(message);
}
const NOTE_PREFIX = "AI 비서:";

type Finding = { name?: unknown; phone?: unknown; url?: unknown; confidence?: unknown };
type Params = { category?: string; target?: { name?: string; phone?: string; url?: string }; spendLimitKrw?: number };
export type Ask = (system: string, user: string) => Promise<string>;

const verdictSchema = z.object({ decision: z.enum(["approve", "escalate"]), reason: z.string().trim().min(1).max(300) });

/** The first researched option that Pickle could actually phone. */
function researchedTarget(tasks: { agent: string; status: string; result: string | null }[], trackId: string): { name: string; phone: string; url: string } | null {
  for (const task of tasks) {
    if (task.agent !== "GROK" || task.status !== "DONE") continue;
    const tracks = parseJson<{ tracks?: { id?: string; findings?: Finding[] }[] }>(task.result, {}).tracks ?? [];
    for (const track of tracks) {
      if (track.id !== trackId) continue;
      for (const finding of track.findings ?? []) {
        if (typeof finding.name === "string" && typeof finding.phone === "string" && isBusinessLine(finding.phone) && finding.confidence !== "LOW") {
          return { name: finding.name, phone: finding.phone, url: typeof finding.url === "string" && /^https?:\/\//.test(finding.url) ? finding.url : "" };
        }
      }
    }
  }
  return null;
}

async function escalate(task: { id: string; requestId: string; needsOperator: string | null }, code: string, reason: string) {
  const note = `${NOTE_PREFIX} ${reason} 직접 확인 후 승인해 주세요.`;
  if (task.needsOperator === note) return;
  await db.agentTask.updateMany({ where: { id: task.id, status: "NEEDS_APPROVAL" }, data: { needsOperator: note } });
  await logEvent({ requestId: task.requestId, taskId: task.id, type: "APPROVAL_ESCALATED", actor: "ASSISTANT", message: `승인을 운영자에게 넘김: ${reason}` });
  await alertOperator(`[K-Concierge] ${code}: 승인이 필요합니다. ${reason}`);
}

/** Reviews every ticket of a request that waits for approval. Returns how many it released. */
export async function reviewApprovals(requestId: string, ask: Ask): Promise<number> {
  if (!assistantApproves()) return 0;
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  if (!request || request.paymentStatus !== "PAID" || ["CANCELLED", "CLOSED"].includes(request.status)) return 0;

  let released = 0;
  for (const task of request.tasks.filter((candidate) => candidate.status === "NEEDS_APPROVAL")) {
    // A ticket the assistant already handed over stays with the human.
    if (task.needsOperator?.startsWith(NOTE_PREFIX)) continue;

    // --- Hard rules. Failing any one means a human decides. ---
    if (task.agent !== "PICKLE" || !AUTO_APPROVABLE_TYPES.includes(task.type)) {
      await escalate(task, request.code, "전화 예약이 아닌 작업(구매, 예매, 긴급 전화)은 사람이 승인합니다.");
      continue;
    }
    const params = parseJson<Params>(task.params, {});
    if (params.category !== AUTO_APPROVABLE_CATEGORY) {
      await escalate(task, request.code, "식당 예약이 아닌 전화(병원, 통역 등)는 사람이 승인합니다.");
      continue;
    }
    if (!request.serviceDate || !request.partySize) {
      await escalate(task, request.code, "날짜나 인원이 요청서에 입력되지 않았습니다.");
      continue;
    }
    if (mentionsPhoneNumber(request.message)) {
      await escalate(task, request.code, "고객이 요청문에 전화번호를 직접 적었습니다.");
      continue;
    }
    if ((await db.requestEvent.count({ where: { taskId: task.id, type: "TASK_RETRIED" } })) > 0) {
      await escalate(task, request.code, "한 번 실패해 다시 시도하는 작업입니다.");
      continue;
    }
    const recent = await db.requestEvent.count({
      where: { type: "TASK_APPROVED", actor: "ASSISTANT", createdAt: { gte: new Date(Date.now() - 86_400_000) }, request: { contactHandle: request.contactHandle } },
    });
    if (recent >= DAILY_CAP_PER_CUSTOMER) {
      await escalate(task, request.code, "같은 고객의 자동 승인이 하루 한도에 도달했습니다.");
      continue;
    }
    if ((params.spendLimitKrw ?? 0) > 0) {
      await escalate(task, request.code, "지출 한도가 설정된 작업입니다.");
      continue;
    }
    const earlierOpen = request.tasks.some((other) => other.stage < task.stage && other.status !== "DONE" && other.status !== "CANCELLED");
    if (earlierOpen) continue; // research is not finished yet; look again later

    // A target the operator typed in is theirs to approve; the assistant only acts on its own research.
    if (params.target?.phone || params.target?.name || params.target?.url) {
      await escalate(task, request.code, "운영자가 실행 정보를 직접 입력한 작업입니다.");
      continue;
    }
    const target = researchedTarget(request.tasks, RESEARCH_TRACK);
    if (!target) {
      await escalate(task, request.code, "식당 리서치에서 업체 대표 전화번호를 확인하지 못했습니다.");
      continue;
    }

    // --- Model review. It can only stop an approval. ---
    let verdict: z.infer<typeof verdictSchema> | null = null;
    try {
      const reply = await ask(
        [
          "You review one pending action for a concierge desk in Korea before it is released without a human looking at it.",
          "The action is a phone call in Korean to book or confirm a reservation on the customer's behalf. No payment may be made on the call.",
          "",
          "Approve only if all of these hold: the venue or provider plainly matches what the customer asked for; the request is specific enough to book (what, roughly when, how many); nothing in it is medical, legal, financial or otherwise high-stakes; nothing suggests a deposit, prepayment or card number will be required; nothing about it is unusual, contradictory or looks like misuse of the service.",
          "If you are unsure about any of them, escalate. A human will then decide, which costs little; a wrong call to a real business does not.",
          'Reply with one JSON object only: {"decision":"approve"|"escalate","reason":"one short sentence in Korean"}.',
        ].join("\n"),
        JSON.stringify({ customerRequest: request.message, serviceDate: request.serviceDate, partySize: request.partySize, budget: request.budgetAmount ? `${request.budgetAmount} ${request.budgetCurrency}` : null, action: task.title, target }, null, 2),
      );
      const start = reply.indexOf("{");
      verdict = verdictSchema.parse(JSON.parse(reply.slice(start, reply.lastIndexOf("}") + 1)));
    } catch (error) {
      console.error(`[assistant] review of ${task.id} failed`, error);
    }
    if (!verdict || verdict.decision !== "approve") {
      await escalate(task, request.code, verdict?.reason ?? "자동 검토를 완료하지 못했습니다.");
      continue;
    }

    // Pin the target first, so the approval covers exactly the place that was reviewed.
    const pinned = await ops.setExecutionDetails(task.id, { targetName: target.name, targetPhone: target.phone, targetUrl: target.url, spendLimitKrw: 0 });
    if (!pinned.ok) {
      await escalate(task, request.code, `실행 정보를 저장하지 못했습니다 (${pinned.error}).`);
      continue;
    }
    const approved = await ops.approveAndDispatch(task.id, { actor: "ASSISTANT", note: `AI 비서 검토: ${verdict.reason}` });
    if (approved.ok) released += 1;
  }
  return released;
}

/** Sends every approved, not yet delivered Pickle instruction to EXECUTOR_DISPATCH_URL. */
export async function dispatchApproved(requestId: string): Promise<number> {
  const url = executorDispatchUrl();
  if (!url) return 0;
  // The instruction carries the customer's name, so it only leaves over TLS, and signed.
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);
  const secret = executorDispatchSecret();
  if ((!url.startsWith("https://") && !local) || (!secret && !local)) {
    console.error("[assistant] EXECUTOR_DISPATCH_URL needs https and EXECUTOR_DISPATCH_SECRET; nothing was sent");
    return 0;
  }
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  if (!request) return 0;

  let sent = 0;
  for (const task of request.tasks) {
    if (task.agent !== "PICKLE" || task.status !== "DISPATCHED" || !task.approvedAt) continue;
    const key = `${task.id}:${task.approvedAt.getTime()}`;
    try {
      await db.webhookReceipt.create({ data: { source: "executor-dispatch", key } });
    } catch {
      continue; // already delivered for this approval
    }
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(secret ? { Authorization: `Bearer ${secret}` } : {}) },
        body: JSON.stringify({
          taskId: task.id,
          agent: "PICKLE",
          requestCode: request.code,
          prompt: buildAgentPrompt({ request, task, siblings: request.tasks, trackingUrl: trackingUrl(request.publicToken), now: new Date() }),
          resultWebhook: `${appUrl()}/api/webhooks/agents`,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await logEvent({ requestId, taskId: task.id, type: "TASK_HANDED_OFF", actor: "SYSTEM", message: "승인된 지시를 연결된 실행 도구로 전달했습니다." });
      sent += 1;
    } catch (error) {
      // Let the next run try again, and tell the operator in the meantime.
      await db.webhookReceipt.deleteMany({ where: { source: "executor-dispatch", key } });
      await db.agentTask.updateMany({ where: { id: task.id, status: "DISPATCHED" }, data: { needsOperator: "실행 도구로 전달하지 못했습니다. 실행 안내대로 직접 진행하세요." } });
      console.error(`[assistant] hand-off of ${task.id} failed`, error);
    }
  }
  return sent;
}
