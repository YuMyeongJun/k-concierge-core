import "server-only";
import { taskTitleKo } from "@/lib/admin-ko";
import { db } from "@/lib/db";
import {
  AGENT_META,
  REQUEST_STATUS_LABEL,
  TASK_STATUS_LABEL,
  formatMoney,
  isOneOf,
  parseJson,
  AGENTS,
  type AgentCode,
  type QuoteLineItem,
  type RequestStatus,
  type TaskStatus,
} from "@/lib/domain";
import { trackingUrl } from "@/lib/env";
import { notifyCustomer } from "@/lib/notify";
import { voidPendingCheckouts } from "@/lib/payments";
import { agentWebhookSchema, quoteLineItemsSchema } from "@/lib/validation";
import { buildBriefingDraft, buildPlanDraft } from "./briefing";
import { logEvent, syncRequestStatus } from "./lifecycle";
import { sumLineItems } from "./pricing";
import { ingestAgentResult } from "./results";
import { canMoveRequest, canMoveTask } from "./state-machine";

/**
 * Everything the operator can do from the control tower. Each function checks
 * the state machine itself; callers (server actions) only add authentication.
 */

export type OpResult = { ok: true; message?: string } | { ok: false; error: string };

const fail = (error: string): OpResult => ({ ok: false, error });

async function loadTask(taskId: string) {
  return db.agentTask.findUnique({ where: { id: taskId }, include: { request: true } });
}

/**
 * Human-in-the-loop gate. Releases a sensitive ticket (a phone call, a booking,
 * a purchase) to its agent. Refuses while the customer has not paid unless the
 * operator explicitly overrides.
 */
export async function approveAndDispatch(taskId: string, options: { overrideUnpaid?: boolean; actor?: string; note?: string } = {}): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  if (task.status !== "NEEDS_APPROVAL") return fail("승인 대기 중인 티켓이 아닙니다");
  if (["CANCELLED", "CLOSED"].includes(task.request.status)) return fail("이미 종료되었거나 취소된 요청입니다");
  if (task.requiresPayment && task.request.paymentStatus !== "PAID" && !options.overrideUnpaid) {
    return fail("고객이 아직 결제하지 않았습니다. 그래도 진행하려면 미결제 진행에 체크하세요.");
  }

  const now = new Date();
  const updated = await db.agentTask.updateMany({
    where: { id: taskId, status: "NEEDS_APPROVAL" },
    data: { status: "DISPATCHED", approvedAt: now, dispatchedAt: now, needsOperator: null },
  });
  if (updated.count === 0) return fail("이미 처리된 티켓입니다");

  const unpaidOverride = task.requiresPayment && task.request.paymentStatus !== "PAID";
  await logEvent({
    requestId: task.requestId,
    taskId,
    type: "TASK_APPROVED",
    actor: options.actor ?? "OPERATOR",
    message: `${task.agent === "PICKLE" ? "실행 승인" : `${AGENT_META[task.agent as AgentCode].nameKo} 승인 및 실행 지시`}: ${taskTitleKo(task.title)}${unpaidOverride ? " (결제 전, 운영자 판단으로 진행)" : ""}.${options.note ? ` ${options.note}` : ""}`,
  });
  await syncRequestStatus(task.requestId);
  return { ok: true, message: task.agent === "PICKLE" ? "승인했습니다. 아래 실행 안내대로 진행하고 결과를 기록하세요." : "승인했습니다. 프롬프트를 복사해 에이전트에 전달하세요." };
}

/** Marks a non-sensitive ticket as handed to its agent. */
export async function markDispatched(taskId: string, options: { actor?: string } = {}): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  const from = task.status as TaskStatus;
  if (from === "NEEDS_APPROVAL") return fail("이 티켓은 승인 후 실행해야 합니다");
  if (!canMoveTask(from, "DISPATCHED")) return fail(`${TASK_STATUS_LABEL[from].ko} 상태의 티켓은 지시 완료로 바꿀 수 없습니다`);

  const updated = await db.agentTask.updateMany({
    where: { id: taskId, status: from },
    data: { status: "DISPATCHED", dispatchedAt: new Date(), needsOperator: null },
  });
  if (updated.count === 0) return fail("이미 처리된 티켓입니다");
  await logEvent({
    requestId: task.requestId,
    taskId,
    type: "TASK_DISPATCHED",
    actor: options.actor ?? "OPERATOR",
    message: `${AGENT_META[task.agent as AgentCode].nameKo}에게 지시 완료: ${taskTitleKo(task.title)}.`,
  });
  await syncRequestStatus(task.requestId);
  return { ok: true };
}

/** Puts a failed ticket back in the queue. A sensitive ticket needs a fresh approval. */
export async function retryTask(taskId: string): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  if (task.status !== "FAILED") return fail("실패한 티켓만 다시 시도할 수 있습니다");
  const to: TaskStatus = task.requiresApproval ? "NEEDS_APPROVAL" : "QUEUED";
  await db.agentTask.update({
    where: { id: taskId },
    data: { status: to, approvedAt: null, dispatchedAt: null, completedAt: null, needsOperator: null },
  });
  await logEvent({
    requestId: task.requestId,
    taskId,
    type: "TASK_RETRIED",
    actor: "OPERATOR",
    message: `다시 대기열로: ${taskTitleKo(task.title)}${task.requiresApproval ? " (다시 승인 필요)" : ""}.`,
  });
  return { ok: true };
}

/**
 * An agent stopped with a question. The operator answers it and the ticket goes
 * back in the queue; the answer travels with the ticket so the next run sees it.
 */
export async function answerAndRequeue(taskId: string, answer: string): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  if (task.status !== "NEEDS_INPUT") return fail("확인 필요 상태인 티켓만 답변할 수 있습니다");
  const text = answer.trim();
  if (text.length < 2) return fail("확인한 내용을 적어 주세요");
  if (text.length > 1000) return fail("답변은 1000자 이내로 적어 주세요");

  const params = parseJson<Record<string, unknown>>(task.params, {});
  const earlier = Array.isArray(params.operatorAnswers) ? (params.operatorAnswers as unknown[]) : [];
  const to: TaskStatus = task.requiresApproval ? "NEEDS_APPROVAL" : "QUEUED";
  await db.agentTask.update({
    where: { id: taskId },
    data: {
      status: to,
      approvedAt: null,
      dispatchedAt: null,
      completedAt: null,
      needsOperator: null,
      params: JSON.stringify({ ...params, operatorAnswers: [...earlier, { question: task.needsOperator ?? task.resultSummary ?? "", answer: text }].slice(-5) }),
    },
  });
  await logEvent({ requestId: task.requestId, taskId, type: "TASK_ANSWERED", actor: "OPERATOR", message: `확인 내용을 전달하고 다시 대기열로: ${taskTitleKo(task.title)}. ${text}` });
  await syncRequestStatus(task.requestId);
  return { ok: true, message: "답변을 전달했습니다." };
}

export async function cancelTask(taskId: string): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  const from = task.status as TaskStatus;
  if (!canMoveTask(from, "CANCELLED")) return fail(`${TASK_STATUS_LABEL[from].ko} 상태의 티켓은 취소할 수 없습니다`);
  await db.agentTask.updateMany({ where: { id: taskId, status: from }, data: { status: "CANCELLED" } });
  await logEvent({
    requestId: task.requestId,
    taskId,
    type: "TASK_CANCELLED",
    actor: "OPERATOR",
    message: `티켓 취소: ${taskTitleKo(task.title)}.`,
  });
  await syncRequestStatus(task.requestId);
  return { ok: true };
}

/**
 * Sets who the desk operator should contact and how much it may spend. Editable only
 * before approval, because the approval covers exactly these details.
 */
export async function setExecutionDetails(
  taskId: string,
  details: { targetName: string; targetPhone: string; targetUrl: string; spendLimitKrw: number },
): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  if (task.agent !== "PICKLE") return fail("실행 정보는 운영자 실행 티켓에만 있습니다");
  if (task.status !== "NEEDS_APPROVAL") return fail("승인된 티켓의 실행 정보는 바꿀 수 없습니다. 다시 시도로 되돌린 뒤 수정하세요.");
  if (!Number.isInteger(details.spendLimitKrw) || details.spendLimitKrw < 0 || details.spendLimitKrw > 100_000_000) {
    return fail("지출 한도는 원 단위 정수여야 합니다");
  }
  const url = details.targetUrl.trim();
  if (url && !/^https?:\/\/\S+$/i.test(url)) return fail("웹사이트 주소는 http:// 또는 https:// 로 시작해야 합니다");

  const params = JSON.parse(task.params || "{}") as Record<string, unknown>;
  params.target = {
    name: details.targetName.trim() || null,
    phone: details.targetPhone.trim() || null,
    url: url || null,
  };
  params.spendLimitKrw = details.spendLimitKrw;
  await db.agentTask.update({ where: { id: taskId }, data: { params: JSON.stringify(params) } });
  return { ok: true, message: "실행 정보를 저장했습니다." };
}

/** Strips a Markdown code fence, if the agent wrapped its JSON in one. */
function unwrapJson(raw: string): string {
  const fenced = raw.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return (fenced ? fenced[1] : raw).trim();
}

/**
 * Records an agent's reply that the operator pasted in by hand. Accepts the
 * agent's JSON object, or plain text, which is stored as a completed result.
 */
export async function submitManualResult(taskId: string, raw: string, options: { actor?: string } = {}): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  const text = raw.trim();
  if (!text) return fail("에이전트의 답변을 먼저 붙여넣으세요");
  if (text.length > 150_000) return fail("답변이 너무 길어 저장할 수 없습니다");

  let payload: unknown;
  try {
    payload = JSON.parse(unwrapJson(text));
  } catch {
    payload = null;
  }

  const isObject = payload !== null && typeof payload === "object" && !Array.isArray(payload);
  const candidate = isObject
    ? { ...(payload as Record<string, unknown>), taskId: task.id, agent: task.agent }
    : { taskId: task.id, agent: task.agent, status: "DONE", summary: text.slice(0, 500), result: { text } };

  if (isObject && !isOneOf(AGENTS, (payload as { agent?: unknown }).agent ?? task.agent)) {
    return fail("붙여넣은 JSON에 알 수 없는 에이전트가 적혀 있습니다");
  }
  if (isObject && (payload as { agent?: unknown }).agent && (payload as { agent?: unknown }).agent !== task.agent) {
    return fail(`이 답변은 ${(payload as { agent: string }).agent}의 것인데 티켓 담당은 ${task.agent}입니다`);
  }

  const parsed = agentWebhookSchema.safeParse(candidate);
  if (!parsed.success) {
    return fail(`올바른 에이전트 결과 형식이 아닙니다: ${parsed.error.issues[0]?.message ?? "형식 오류"}`);
  }
  if (parsed.data.status === "IN_PROGRESS") return fail("완료된 결과(DONE, NEEDS_INPUT, FAILED)를 붙여넣으세요");

  const outcome = await ingestAgentResult(parsed.data, { actor: options.actor ?? "OPERATOR" });
  if (!outcome.ok) return fail(outcome.error);
  return { ok: true, message: "결과를 기록했습니다." };
}

/**
 * The operator did the call or the booking themselves and reports how it went.
 * `note` goes to the customer as written, so it is asked for in their language.
 */
export async function recordExecution(taskId: string, note: string, failed: boolean, contact = ""): Promise<OpResult> {
  const task = await loadTask(taskId);
  if (!task) return fail("티켓을 찾을 수 없습니다");
  if (task.agent !== "PICKLE") return fail("운영자 실행 티켓이 아닙니다");
  const summary = note.trim();
  if (summary.length < 5) return fail("결과를 한 문장 이상 적어 주세요");
  if (summary.length > 500) return fail("결과는 500자 이내로 적어 주세요");
  const outcome = await ingestAgentResult(
    {
      taskId: task.id,
      agent: "PICKLE",
      status: failed ? "FAILED" : "DONE",
      summary,
      // Final QA reads this. Without it Duet treats a one-line result as unverified and holds every briefing.
      result: {
        doneBy: "operator",
        outcome: failed ? "FAILED" : "CONFIRMED",
        recordedAt: new Date().toISOString(),
        confirmedWith: contact.trim().slice(0, 120) || null,
        provenance: "Recorded first-hand by the human desk operator who made the call or the booking. The summary is their own account, not a relayed claim. Korean phone bookings often have no reference number.",
      },
      needsOperator: null,
    },
    { actor: "OPERATOR" },
  );
  if (!outcome.ok) return fail(outcome.error);
  return { ok: true, message: failed ? "실패로 기록했습니다." : "결과를 기록했습니다." };
}

export async function setQuote(requestId: string, lineItems: QuoteLineItem[]): Promise<OpResult> {
  const parsed = quoteLineItemsSchema.safeParse(lineItems);
  if (!parsed.success) return fail("견적 항목마다 이름과 0 이상의 금액이 필요합니다");
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  if (request.paymentStatus === "PAID") return fail("결제 후에는 견적을 바꿀 수 없습니다");
  if (request.paymentStatus === "PENDING") {
    // The customer has an open checkout for the old amount; cancel it before the price changes.
    const voided = await voidPendingCheckouts(requestId);
    if (!voided.ok) return fail(voided.error ?? "Could not cancel the open checkout");
  }

  const total = sumLineItems(parsed.data);
  await db.request.update({
    where: { id: requestId },
    data: { quoteAmountCents: total, quoteLineItems: JSON.stringify(parsed.data) },
  });
  await logEvent({
    requestId,
    type: "QUOTE_UPDATED",
    actor: "OPERATOR",
    message: `견적을 ${formatMoney(total, request.quoteCurrency)}(으)로 설정했습니다.`,
  });
  return { ok: true, message: "견적을 저장했습니다." };
}

/** Sends the current quote to the customer with the payment link. */
export async function sendQuote(requestId: string, options: { actor?: string } = {}): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  if (request.paymentStatus === "PAID") return fail("이미 결제된 요청입니다");
  if (request.quoteAmountCents <= 0) return fail("견적 금액을 먼저 입력하세요");
  if (!request.planDraft?.trim()) return fail("무료 플랜을 먼저 작성하거나 결과로 초안을 만드세요");
  const status = request.status as RequestStatus;
  if (status === "CANCELLED" || status === "CLOSED") return fail("이미 종료되었거나 취소된 요청입니다");

  if (status === "PLANNED") {
    await db.request.updateMany({ where: { id: requestId, status: "PLANNED" }, data: { status: "QUOTED" } });
  }
  await db.request.update({ where: { id: requestId }, data: { planSentAt: new Date() } });
  const lines = (JSON.parse(request.quoteLineItems || "[]") as QuoteLineItem[])
    .map((item) => `- ${item.label}: ${formatMoney(item.amountCents, request.quoteCurrency)}`)
    .join("\n");
  await notifyCustomer(requestId, "QUOTE", {
    subject: `Your free plan · ${request.code}`,
    body: [
      `Hello ${request.customerName.trim().split(/\s+/)[0]},`,
      "",
      `Your free plan for request ${request.code} is ready. Open the link below to see the options we found.`,
      "",
      "There is nothing to pay so far. If you would like us to make the call or the booking for you, the desk fee is:",
      lines,
      `Total service fee: ${formatMoney(request.quoteAmountCents, request.quoteCurrency)}`,
      "",
      "Venue, provider, and product costs are billed at cost and are not included.",
      "",
      `See your plan, and pay only if you want us to go ahead: ${trackingUrl(request.publicToken)}`,
      "",
      "K-Concierge AI desk",
    ].join("\n"),
  });
  await logEvent({
    requestId,
    type: "QUOTE_SENT",
    actor: options.actor ?? "OPERATOR",
    message: `무료 플랜과 견적 ${formatMoney(request.quoteAmountCents, request.quoteCurrency)}을(를) 고객에게 발송했습니다.`,
  });
  return { ok: true, message: "플랜과 견적을 발송했습니다." };
}

export async function setRequestStatus(requestId: string, to: RequestStatus): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  const from = request.status as RequestStatus;
  if (from === to) return { ok: true };
  if (!canMoveRequest(from, to)) {
    return fail(`${REQUEST_STATUS_LABEL[from].ko}에서 ${REQUEST_STATUS_LABEL[to].ko}(으)로 바꿀 수 없습니다`);
  }
  if (to === "DELIVERED" && request.briefingStatus !== "SENT") return fail("브리핑을 발송하면 완료로 바뀝니다");
  if (to === "PAID" && request.paymentStatus !== "PAID") return fail("결제가 확인되면 자동으로 결제 완료가 됩니다");

  const updated = await db.request.updateMany({ where: { id: requestId, status: from }, data: { status: to } });
  if (updated.count === 0) return fail("그사이 요청 상태가 바뀌었습니다. 새로고침 후 다시 시도하세요");

  if (to === "CANCELLED") {
    // Nothing should keep running for a cancelled request.
    await db.agentTask.updateMany({
      where: { requestId, status: { notIn: ["DONE", "CANCELLED"] } },
      data: { status: "CANCELLED" },
    });
  }
  await logEvent({
    requestId,
    type: "STATUS_CHANGED",
    actor: "OPERATOR",
    message: `상태 변경: ${REQUEST_STATUS_LABEL[to].ko}.`,
  });
  return { ok: true };
}

export async function savePlan(requestId: string, text: string): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  const body = text.trim();
  if (!body) return fail("플랜 내용이 비어 있습니다");
  if (body.length > 8000) return fail("플랜이 너무 깁니다");
  await db.request.update({ where: { id: requestId }, data: { planDraft: body } });
  return { ok: true, message: request.planSentAt ? "플랜을 저장했습니다. 고객 페이지에 바로 반영됩니다." : "플랜 초안을 저장했습니다." };
}

/** Rebuilds the free plan from finished research, replacing the operator's edits. */
export async function regeneratePlan(requestId: string): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  await db.request.update({ where: { id: requestId }, data: { planDraft: buildPlanDraft(request, request.tasks) } });
  return { ok: true, message: "리서치 결과로 플랜 초안을 만들었습니다." };
}

export async function saveBriefing(requestId: string, text: string): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  if (request.briefingStatus === "SENT") return fail("브리핑이 이미 발송되었습니다");
  const body = text.trim();
  if (!body) return fail("브리핑 내용이 비어 있습니다");
  if (body.length > 8000) return fail("브리핑이 너무 깁니다");
  await db.request.update({ where: { id: requestId }, data: { briefingDraft: body, briefingStatus: "DRAFT" } });
  return { ok: true, message: "초안을 저장했습니다." };
}

/** Rebuilds the draft from the agents' current results, replacing the operator's edits. */
export async function regenerateBriefing(requestId: string): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId }, include: { tasks: true } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  if (request.briefingStatus === "SENT") return fail("브리핑이 이미 발송되었습니다");
  await db.request.update({
    where: { id: requestId },
    data: {
      briefingDraft: buildBriefingDraft(request, request.tasks, trackingUrl(request.publicToken)),
      briefingStatus: "DRAFT",
    },
  });
  return { ok: true, message: "에이전트 결과로 초안을 다시 만들었습니다." };
}

/** Sends the briefing to the customer and marks the request delivered. */
export async function sendBriefing(requestId: string, options: { actor?: string } = {}): Promise<OpResult> {
  const request = await db.request.findUnique({ where: { id: requestId } });
  if (!request) return fail("요청을 찾을 수 없습니다");
  if (request.briefingStatus === "SENT") return fail("브리핑이 이미 발송되었습니다");
  if (request.status !== "REVIEW") return fail("요청이 검수 단계일 때 브리핑을 보낼 수 있습니다");
  const body = request.briefingDraft?.trim();
  if (!body) return fail("브리핑을 먼저 작성하거나 생성하세요");

  const now = new Date();
  const claimed = await db.request.updateMany({
    where: { id: requestId, status: "REVIEW", briefingStatus: { not: "SENT" } },
    data: { briefingStatus: "SENT", briefingSentAt: now, status: "DELIVERED" },
  });
  if (claimed.count === 0) return fail("브리핑이 이미 발송되었습니다");

  await notifyCustomer(requestId, "BRIEFING", { subject: `Your K-Concierge briefing · ${request.code}`, body });
  await logEvent({
    requestId,
    type: "BRIEFING_SENT",
    actor: options.actor ?? "OPERATOR",
    message: "최종 브리핑을 고객에게 발송했습니다. 요청 완료.",
  });
  return { ok: true, message: "브리핑을 발송했습니다." };
}

/** For messages the operator sent by hand over WhatsApp or Instagram. */
export async function markNotificationSent(notificationId: string): Promise<OpResult> {
  const notification = await db.notification.findUnique({ where: { id: notificationId } });
  if (!notification) return fail("메시지를 찾을 수 없습니다");
  if (notification.status === "SENT") return { ok: true };
  await db.notification.update({
    where: { id: notificationId },
    data: { status: "SENT", provider: notification.provider ?? "manual", sentAt: new Date(), error: null },
  });
  return { ok: true };
}

export async function saveOperatorNotes(requestId: string, notes: string): Promise<OpResult> {
  if (notes.length > 4000) return fail("메모가 너무 깁니다");
  await db.request.update({ where: { id: requestId }, data: { operatorNotes: notes.trim() || null } });
  return { ok: true, message: "메모를 저장했습니다." };
}
