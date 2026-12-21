import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/domain";
import { errorJson, json, readJson } from "@/lib/http";
import { createRequest } from "@/lib/orchestrator/intake";
import { kickAutopilot } from "@/lib/orchestrator/kick";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { fieldErrors, webRequestSchema } from "@/lib/validation";

/**
 * POST /api/requests — public intake.
 * Validates the customer's request, classifies it, creates one work ticket per
 * agent involved, prices it, and returns the tracking link.
 */
export const maxDuration = 300;

export async function POST(request: Request) {
  const limit = rateLimit(`requests:${clientIp(request.headers)}`, 8, 10 * 60 * 1000);
  if (!limit.allowed) {
    return json(
      { ok: false, error: "Too many requests. Please try again in a few minutes." },
      429,
      { "Retry-After": String(limit.retryAfterSec) },
    );
  }

  const body = await readJson(request);
  if (body === null) return errorJson(400, "Send a JSON body");

  const parsed = webRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorJson(422, "Please check the highlighted fields", { fieldErrors: fieldErrors(parsed.error) });
  }

  // Honeypot: bots fill every field. Answer as if it worked, store nothing.
  if (parsed.data.website) return json({ ok: true, code: "KC-000000-0000", trackingUrl: null }, 201);

  try {
    const created = await createRequest(parsed.data, { source: "WEB" });
    kickAutopilot(created.id);
    return json(
      {
        ok: true,
        code: created.code,
        trackingUrl: created.trackingUrl,
        trackingPath: `/r/${created.publicToken}`,
        categories: created.categories,
        urgency: created.urgency,
        quote: created.quote,
        agents: [...new Set(created.tasks.map((task) => task.agent))],
        ticketCount: created.tasks.length,
      },
      201,
    );
  } catch (error) {
    console.error("[api/requests] intake failed", error);
    return errorJson(500, "We could not save your request. Please try again.");
  }
}

/** GET /api/requests — operator only. Lists requests, newest first. */
export async function GET(request: Request) {
  if (!(await isAdmin())) return errorJson(401, "Unauthorized");

  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const take = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);

  const rows = await db.request.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take,
    include: { tasks: { select: { id: true, agent: true, type: true, status: true, stage: true } } },
  });

  return json({
    ok: true,
    requests: rows.map((row) => ({
      id: row.id,
      code: row.code,
      status: row.status,
      paymentStatus: row.paymentStatus,
      urgency: row.urgency,
      customerName: row.customerName,
      contactChannel: row.contactChannel,
      categories: parseJson<string[]>(row.categories, []),
      serviceDate: row.serviceDate,
      quoteAmountCents: row.quoteAmountCents,
      quoteCurrency: row.quoteCurrency,
      createdAt: row.createdAt,
      tasks: row.tasks,
    })),
  });
}
