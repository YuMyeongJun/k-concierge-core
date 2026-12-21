import "server-only";
import { db } from "@/lib/db";
import { taskTitleKo } from "@/lib/admin-ko";
import { AGENT_META, TASK_STATUS_LABEL, formatMoney, type AgentCode, type TaskStatus } from "@/lib/domain";
import { trackingUrl } from "@/lib/env";
import { alertOperator, notifyCustomer } from "@/lib/notify";
import { duetQuoteSchema, type AgentWebhookInput } from "@/lib/validation";
import { logEvent, syncRequestStatus } from "./lifecycle";
import { rememberPlaces } from "./places";
import { canMoveTask } from "./state-machine";

/**
 * Applies an agent's reported result to its ticket and runs the follow-on
 * effects. Called by the agents webhook and by the control tower when the
 * operator pastes an agent's reply by hand.
 */

const MAX_RESULT_BYTES = 200_000;

export type IngestOutcome =
  | { ok: true; duplicate: boolean; taskStatus: TaskStatus; requestStatus: string; requestCode: string }
  | { ok: false; httpStatus: 404 | 409 | 413; error: string };

export async function ingestAgentResult(
  input: AgentWebhookInput,
  options: { actor?: string } = {},
): Promise<IngestOutcome> {
  const task = await db.agentTask.findUnique({ where: { id: input.taskId }, include: { request: true } });
  if (!task) return { ok: false, httpStatus: 404, error: "Unknown taskId" };
  if (task.agent !== input.agent) {
    return { ok: false, httpStatus: 409, error: `Task ${task.id} belongs to ${task.agent}, not ${input.agent}` };
  }

  const request = task.request;
  const actor = options.actor ?? input.agent;

  if (input.idempotencyKey) {
    try {
      await db.webhookReceipt.create({ data: { source: "agent", key: `${task.id}:${input.idempotencyKey}` } });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        return {
          ok: true,
          duplicate: true,
          taskStatus: task.status as TaskStatus,
          requestStatus: request.status,
          requestCode: request.code,
        };
      }
      throw error;
    }
  }

  const from = task.status as TaskStatus;
  const to = input.status as TaskStatus;

  // An agent must never be able to report work on a sensitive ticket the operator has not released.
  if (task.requiresApproval && !task.approvedAt) {
    return { ok: false, httpStatus: 409, error: "Task is awaiting operator approval; result rejected" };
  }
  if (from === "DONE" || from === "CANCELLED") {
    return { ok: false, httpStatus: 409, error: `Task is already ${from.toLowerCase()}` };
  }
  if (from !== to && !canMoveTask(from, to)) {
    return { ok: false, httpStatus: 409, error: `Task cannot move from ${from} to ${to}` };
  }

  const resultJson = input.result ? JSON.stringify(input.result) : null;
  if (resultJson && Buffer.byteLength(resultJson) > MAX_RESULT_BYTES) {
    return { ok: false, httpStatus: 413, error: "Result payload is too large" };
  }

  const now = new Date();
  // Conditional write: only the caller that still sees the status we read gets to apply the result.
  const written = await db.agentTask.updateMany({
    where: { id: task.id, status: from },
    data: {
      status: to,
      ...(resultJson ? { result: resultJson } : {}),
      ...(input.summary ? { resultSummary: input.summary } : {}),
      needsOperator: to === "NEEDS_INPUT" || to === "FAILED" ? (input.needsOperator ?? null) : null,
      completedAt: to === "DONE" ? now : null,
      dispatchedAt: task.dispatchedAt ?? now,
    },
  });
  if (written.count === 0) {
    return { ok: false, httpStatus: 409, error: "Task was updated by someone else; retry with its current state" };
  }

  const agentName = AGENT_META[input.agent as AgentCode].nameKo;
  await logEvent({
    requestId: request.id,
    taskId: task.id,
    type: `TASK_${to}`,
    actor,
    message: `${agentName}, ${taskTitleKo(task.title)}: ${TASK_STATUS_LABEL[to as TaskStatus]?.ko ?? to}${input.summary ? `. ${input.summary}` : ""}`,
  });

  if (to === "DONE") {
    await applyDoneEffects({ task, request, input });
    await rememberPlaces(task.id);
  } else if (to === "NEEDS_INPUT" || to === "FAILED") {
    await alertOperator(
      `${request.code}: ${agentName} reported ${to}${input.needsOperator ? ` — ${input.needsOperator}` : ""}`,
    );
  }

  await syncRequestStatus(request.id);
  const fresh = await db.request.findUnique({ where: { id: request.id }, select: { status: true } });

  return {
    ok: true,
    duplicate: false,
    taskStatus: to,
    requestStatus: fresh?.status ?? request.status,
    requestCode: request.code,
  };
}

async function applyDoneEffects(ctx: {
  task: { id: string; agent: string; type: string; stage: number; title: string };
  request: { id: string; code: string; publicToken: string; paymentStatus: string; briefingStatus: string; customerName: string };
  input: AgentWebhookInput;
}): Promise<void> {
  const { task, request, input } = ctx;
  const result = input.result ?? {};

  // Duet's quote replaces the automatic estimate, but only until the customer has paid.
  // It is stored, not sent: the operator reviews it and presses "Send quote".
  if (task.agent === "DUET" && task.type === "intake_quote" && request.paymentStatus === "UNPAID") {
    const parsed = duetQuoteSchema.safeParse(result.quote);
    if (parsed.success) {
      await db.request.update({
        where: { id: request.id },
        data: {
          quoteAmountCents: parsed.data.totalCents,
          quoteCurrency: parsed.data.currency,
          quoteLineItems: JSON.stringify(parsed.data.lineItems),
        },
      });
      await logEvent({
        requestId: request.id,
        taskId: task.id,
        type: "QUOTE_PROPOSED",
        actor: "DUET",
        message: `듀엣이 견적 ${formatMoney(parsed.data.totalCents)}을(를) 제안했습니다. 확인 후 고객에게 발송하세요.`,
      });
    } else if (result.quote !== undefined) {
      await logEvent({
        requestId: request.id,
        taskId: task.id,
        type: "QUOTE_REJECTED",
        actor: "SYSTEM",
        message: "듀엣의 견적을 적용하지 않았습니다. 항목 합계가 맞지 않거나 형식이 잘못되었습니다.",
      });
    }
  }

  // Duet's final briefing becomes the draft the operator reviews before sending.
  if (task.agent === "DUET" && task.type === "final_qa_briefing" && request.briefingStatus !== "SENT") {
    const message = (result.briefing as { message?: unknown } | undefined)?.message;
    if (typeof message === "string" && message.trim()) {
      await db.request.update({
        where: { id: request.id },
        data: { briefingDraft: message.trim(), briefingStatus: "DRAFT" },
      });
    }
  }

  // Execution milestones reach the customer as a fixed, factual update. Agent-written text
  // goes to the customer only through the briefing, which the operator approves.
  if (task.stage === 2) {
    await notifyCustomer(request.id, "UPDATE", {
      subject: `Update on your request · ${request.code}`,
      body: [
        `Hello ${request.customerName.trim().split(/\s+/)[0]},`,
        "",
        `Good news: a step of your request ${request.code} is done.`,
        ...(input.summary ? ["", input.summary] : []),
        "",
        "We are checking the details and will send your full briefing shortly.",
        "",
        `Follow progress: ${trackingUrl(request.publicToken)}`,
        "",
        "K-Concierge AI desk",
      ].join("\n"),
    });
  }
}
