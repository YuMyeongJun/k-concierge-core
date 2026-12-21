import { secretsMatch } from "@/lib/auth";
import { agentWebhookSecret } from "@/lib/env";
import { bearerToken, errorJson, json, readJson } from "@/lib/http";
import { kickAutopilotForTask } from "@/lib/orchestrator/kick";
import { ingestAgentResult } from "@/lib/orchestrator/results";
import { fieldErrors, agentWebhookSchema } from "@/lib/validation";

/**
 * POST /api/webhooks/agents — an agent (or a Make / Slack / Notion automation
 * acting for one) reports progress or a finished result for a work ticket.
 *
 * Auth:  Authorization: Bearer <AGENT_WEBHOOK_SECRET>
 * Body:  agents/shared/webhook-envelope.schema.json. An agent's output object is a valid body as-is.
 *
 * Effects: updates the ticket, advances the request through its state machine,
 * and queues the customer notification that the new state calls for.
 */
export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = agentWebhookSecret();
  if (!secret) return errorJson(503, "AGENT_WEBHOOK_SECRET is not configured on the server");
  if (!secretsMatch(bearerToken(request), secret)) return errorJson(401, "Invalid webhook secret");

  const body = await readJson(request);
  if (body === null) return errorJson(400, "Send a JSON body");

  const parsed = agentWebhookSchema.safeParse(body);
  if (!parsed.success) return errorJson(422, "Invalid payload", { fieldErrors: fieldErrors(parsed.error) });

  const headerKey = request.headers.get("idempotency-key");
  const input = { ...parsed.data, idempotencyKey: parsed.data.idempotencyKey ?? headerKey ?? undefined };

  try {
    const outcome = await ingestAgentResult(input);
    if (!outcome.ok) return errorJson(outcome.httpStatus, outcome.error);
    // The execution step finishing is what lets the final QA ticket start.
    if (!outcome.duplicate) await kickAutopilotForTask(input.taskId);
    return json({
      ok: true,
      duplicate: outcome.duplicate,
      requestCode: outcome.requestCode,
      taskStatus: outcome.taskStatus,
      requestStatus: outcome.requestStatus,
    });
  } catch (error) {
    console.error("[webhooks/agents] ingest failed", error);
    return errorJson(500, "Could not record the result");
  }
}
