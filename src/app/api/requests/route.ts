import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/domain";
import { errorJson, json, readJson } from "@/lib/http";
import { pilotDailyLimit, pilotMode } from "@/lib/env";
import { classifyRequest } from "@/lib/orchestrator/classifier";
import { createRequest } from "@/lib/orchestrator/intake";
import { logEvent } from "@/lib/orchestrator/lifecycle";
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

  // Pilot: restaurant requests only, and a daily cap so a burst cannot run up the AI bill.
  if (pilotMode()) {
    const korean = parsed.data.language === "ko";
    const { categories } = classifyRequest({ message: parsed.data.message, serviceDate: null, hint: parsed.data.category ?? null });
    if (!categories.every((category) => category === "DINING" || category === "GENERAL")) {
      return errorJson(
        422,
        korean
          ? "시범 운영 기간에는 식당 추천과 예약 요청만 받습니다. 긴급한 상황은 112(경찰), 119(구급), 1330(관광 안내)으로 연락하세요."
          : "During our pilot we only take restaurant requests. In an emergency call 112 (police), 119 (ambulance) or 1330 (travel helpline, English).",
        { pilot: "scope" },
      );
    }
    // Email is the only channel the desk can answer automatically.
    if (parsed.data.contactChannel !== "EMAIL") {
      return errorJson(422, "Please check the highlighted fields", {
        fieldErrors: { contactHandle: korean ? "시범 기간에는 이메일로만 안내를 보냅니다. 이메일 주소를 입력해 주세요." : "During the pilot we can only reply by email. Please give an email address." },
      });
    }
    const need = korean
      ? { serviceDate: "날짜를 골라 주세요.", serviceTime: "시간을 골라 주세요.", partySize: "인원을 알려 주세요." }
      : { serviceDate: "Choose the day.", serviceTime: "Choose the time.", partySize: "Tell us how many people." };
    const missing = Object.fromEntries(
      (["serviceDate", "serviceTime", "partySize"] as const).filter((key) => parsed.data[key] == null || parsed.data[key] === "").map((key) => [key, need[key]]),
    );
    if (Object.keys(missing).length > 0) return errorJson(422, "Please check the highlighted fields", { fieldErrors: missing });
    const kstMidnight = new Date(Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000) * 86_400_000 - 9 * 3_600_000);
    if ((await db.request.count({ where: { createdAt: { gte: kstMidnight }, source: "WEB" } })) >= pilotDailyLimit()) {
      return errorJson(429, korean ? "오늘 받을 수 있는 요청이 모두 찼습니다. 내일 다시 요청해 주세요." : "We have taken all the requests we can today. Please come back tomorrow.", { pilot: "full" });
    }
  }

  try {
    const created = await createRequest(parsed.data, { source: "WEB" });
    // Which channel the visitor came from (a `?ref=` tag on the link they followed), for the pilot's numbers.
    const ref = (body as { ref?: unknown }).ref;
    if (typeof ref === "string" && /^[a-z0-9-]{1,30}$/.test(ref)) {
      await logEvent({ requestId: created.id, type: "REFERRAL", actor: "SYSTEM", message: `유입 경로: ${ref}` });
    }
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
