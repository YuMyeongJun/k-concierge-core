import { secretsMatch } from "@/lib/auth";
import { db } from "@/lib/db";
import { agentWebhookSecret } from "@/lib/env";
import { bearerToken, errorJson, json, readJson } from "@/lib/http";
import { createRequest } from "@/lib/orchestrator/intake";
import { kickAutopilot } from "@/lib/orchestrator/kick";
import { dmInboundSchema, fieldErrors, requestInputSchema } from "@/lib/validation";

/**
 * POST /api/webhooks/muse — an Instagram or Threads DM arrives.
 *
 * Meta's messaging webhooks are forwarded here by Muse or by an automation
 * (Make, n8n). The DM becomes a request and runs through the same router as
 * the web form, with a Muse ticket to answer the customer in their thread.
 *
 * Auth:  Authorization: Bearer <AGENT_WEBHOOK_SECRET>
 * Body:  { platform, handle, text, name?, language?, messageId? }
 */
export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = agentWebhookSecret();
  if (!secret) return errorJson(503, "AGENT_WEBHOOK_SECRET is not configured on the server");
  if (!secretsMatch(bearerToken(request), secret)) return errorJson(401, "Invalid webhook secret");

  const body = await readJson(request);
  if (body === null) return errorJson(400, "Send a JSON body");

  const parsed = dmInboundSchema.safeParse(body);
  if (!parsed.success) return errorJson(422, "Invalid payload", { fieldErrors: fieldErrors(parsed.error) });
  const dm = parsed.data;

  // Meta redelivers webhooks; the same message must not open a second request.
  if (dm.messageId) {
    try {
      await db.webhookReceipt.create({ data: { source: "muse", key: `${dm.platform}:${dm.messageId}` } });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") return json({ ok: true, duplicate: true });
      throw error;
    }
  }

  const handle = dm.handle.startsWith("@") ? dm.handle : `@${dm.handle}`;
  const input = requestInputSchema.safeParse({
    customerName: dm.name || handle,
    contactChannel: "INSTAGRAM",
    contactHandle: handle,
    language: dm.language ?? "en",
    // Very short DMs ("hi") still open a request so that Muse replies and asks for details.
    message: dm.text.length >= 10 ? dm.text : `${dm.text} (short DM; details to be confirmed)`,
  });
  if (!input.success) return errorJson(422, "Could not build a request from this DM", { fieldErrors: fieldErrors(input.error) });

  try {
    const created = await createRequest(input.data, {
      source: dm.platform === "THREADS" ? "THREADS_DM" : "INSTAGRAM_DM",
    });
    kickAutopilot(created.id);
    return json({ ok: true, duplicate: false, code: created.code, trackingUrl: created.trackingUrl }, 201);
  } catch (error) {
    console.error("[webhooks/muse] intake failed", error);
    return errorJson(500, "Could not save the request");
  }
}
