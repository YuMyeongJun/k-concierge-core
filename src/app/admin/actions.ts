"use server";

import { automationEnabled } from "@/lib/env";
import { kickAutopilot, kickAutopilotForTask } from "@/lib/orchestrator/kick";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { assertAdmin, endAdminSession, isAdminConfigured, startAdminSession, verifyAdminPassword } from "@/lib/auth";
import { REQUEST_STATUSES, isOneOf, type QuoteLineItem } from "@/lib/domain";
import { retryNotification } from "@/lib/notify";
import * as ops from "@/lib/orchestrator/operations";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export type ActionState = { ok: boolean; message: string } | null;

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

/**
 * Single entry point for every control-tower mutation. Server actions are
 * reachable by direct POST, so the session is verified here on every call,
 * not just in the page that renders the button.
 */
export async function runAdminAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
  } catch {
    return { ok: false, message: "세션이 만료되었습니다. 다시 로그인하세요." };
  }

  const intent = text(formData, "intent");
  const taskId = text(formData, "taskId");
  const requestId = text(formData, "requestId");
  let result: ops.OpResult;

  try {
    switch (intent) {
      case "approve":
        result = await ops.approveAndDispatch(taskId, { overrideUnpaid: formData.get("overrideUnpaid") === "on" });
        break;
      case "dispatch":
        result = await ops.markDispatched(taskId);
        break;
      case "answer":
        result = await ops.answerAndRequeue(taskId, text(formData, "answer"));
        break;
      case "retry":
        result = await ops.retryTask(taskId);
        break;
      case "cancelTask":
        result = await ops.cancelTask(taskId);
        break;
      case "execDetails":
        result = await ops.setExecutionDetails(taskId, {
          targetName: text(formData, "targetName"),
          targetPhone: text(formData, "targetPhone"),
          targetUrl: text(formData, "targetUrl"),
          spendLimitKrw: Number(text(formData, "spendLimitKrw") || 0),
        });
        break;
      case "execResult":
        result = await ops.recordExecution(taskId, text(formData, "note"), formData.get("failed") === "on", text(formData, "contact"));
        break;
      case "manualResult":
        result = await ops.submitManualResult(taskId, text(formData, "reply"));
        break;
      case "setQuote": {
        let lines: QuoteLineItem[] = [];
        try {
          lines = JSON.parse(text(formData, "lineItems")) as QuoteLineItem[];
        } catch {
          return { ok: false, message: "견적 항목을 읽을 수 없습니다." };
        }
        result = await ops.setQuote(requestId, lines);
        break;
      }
      case "savePlan":
        result = await ops.savePlan(requestId, text(formData, "plan"));
        break;
      case "regenPlan":
        result = await ops.regeneratePlan(requestId);
        break;
      case "sendQuote": {
        if (formData.has("plan")) {
          const saved = await ops.savePlan(requestId, text(formData, "plan"));
          if (!saved.ok) {
            result = saved;
            break;
          }
        }
        result = await ops.sendQuote(requestId);
        break;
      }
      case "status": {
        const to = text(formData, "to");
        if (!isOneOf(REQUEST_STATUSES, to)) return { ok: false, message: "알 수 없는 상태입니다." };
        result = await ops.setRequestStatus(requestId, to);
        break;
      }
      case "saveBriefing":
        result = await ops.saveBriefing(requestId, text(formData, "briefing"));
        break;
      case "regenBriefing":
        result = await ops.regenerateBriefing(requestId);
        break;
      case "sendBriefing": {
        // Send exactly what is in the editor, so an unsaved edit is not lost.
        const saved = await ops.saveBriefing(requestId, text(formData, "briefing"));
        result = saved.ok ? await ops.sendBriefing(requestId) : saved;
        break;
      }
      case "notifSent":
        result = await ops.markNotificationSent(text(formData, "notificationId"));
        break;
      case "notifRetry":
        await retryNotification(text(formData, "notificationId"));
        result = { ok: true, message: "발송을 다시 시도했습니다." };
        break;
      case "autopilot":
        if (!automationEnabled()) return { ok: false, message: "오토파일럿이 꺼져 있습니다. ANTHROPIC_API_KEY 를 설정하세요." };
        kickAutopilot(requestId);
        refresh();
        return { ok: true, message: "오토파일럿을 시작했습니다. 잠시 후 화면이 갱신됩니다." };
      case "notes":
        result = await ops.saveOperatorNotes(requestId, text(formData, "notes"));
        break;
      default:
        return { ok: false, message: "알 수 없는 작업입니다." };
    }
  } catch (error) {
    console.error(`[admin] ${intent} failed`, error);
    return { ok: false, message: "문제가 발생했습니다. 변경된 내용은 없습니다." };
  }

  // A pasted result, a retry or an approval can unblock tickets autopilot is able to run.
  if (result.ok && ["manualResult", "execResult", "answer", "retry", "approve", "status"].includes(intent)) {
    if (requestId) kickAutopilot(requestId);
    else await kickAutopilotForTask(taskId);
  }

  refresh();
  return result.ok ? { ok: true, message: result.message ?? "완료했습니다." } : { ok: false, message: result.error };
}

export async function signIn(_previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!isAdminConfigured()) return { ok: false, message: "서버에 ADMIN_PASSWORD 가 설정되지 않았습니다." };

  const limit = rateLimit(`login:${clientIp(await headers())}`, 5, 10 * 60 * 1000);
  if (!limit.allowed) return { ok: false, message: "시도가 너무 많습니다. 몇 분 뒤 다시 시도하세요." };

  if (!verifyAdminPassword(text(formData, "password"))) return { ok: false, message: "비밀번호가 올바르지 않습니다." };
  await startAdminSession();
  redirect("/admin");
}

export async function signOut(): Promise<void> {
  await endAdminSession();
  redirect("/admin/login");
}
