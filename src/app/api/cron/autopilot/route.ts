import { timingSafeEqual } from "node:crypto";
import { isAdmin } from "@/lib/auth";
import { automationEnabled, cronSecret } from "@/lib/env";
import { errorJson, json } from "@/lib/http";
import { runAutopilotSweep } from "@/lib/orchestrator/autopilot";

export const maxDuration = 300;

function hasCronSecret(request: Request): boolean {
  const secret = cronSecret();
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * GET /api/cron/autopilot — picks up every open request with work autopilot can do.
 * Covers runs that a restart or a serverless timeout cut short. Call it from a
 * scheduler with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this itself).
 */
export async function GET(request: Request) {
  if (!hasCronSecret(request) && !(await isAdmin())) return errorJson(401, "Unauthorized");
  if (!automationEnabled()) return json({ ok: true, enabled: false, requests: 0, ran: 0, failed: 0 });
  const outcome = await runAutopilotSweep();
  return json({ ok: true, enabled: true, ...outcome });
}
