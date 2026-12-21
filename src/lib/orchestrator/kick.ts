import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { automationEnabled } from "@/lib/env";
import { runAutopilot } from "./autopilot";

/**
 * Starts autopilot for a request once the current response has been sent, so
 * the customer or the operator never waits on a model call. Best effort: the
 * cron sweep (/api/cron/autopilot) picks up anything a stopped process left.
 * Call this from route handlers and server actions only.
 */
export function kickAutopilot(requestId: string | null | undefined): void {
  if (!requestId || !automationEnabled()) return;
  after(async () => {
    try {
      await runAutopilot(requestId);
    } catch (error) {
      console.error(`[autopilot] kick for ${requestId} failed`, error);
    }
  });
}

export async function kickAutopilotForTask(taskId: string | null | undefined): Promise<void> {
  if (!taskId || !automationEnabled()) return;
  const task = await db.agentTask.findUnique({ where: { id: taskId }, select: { requestId: true } });
  kickAutopilot(task?.requestId);
}
