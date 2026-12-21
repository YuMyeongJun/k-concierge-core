import { errorJson, json, readJson } from "@/lib/http";
import { createCheckout } from "@/lib/payments";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/checkout — starts payment for a request's current quote.
 * Body: { token } where token is the request's public tracking token.
 * Returns a Stripe Checkout URL, or a local test-payment URL in mock mode.
 */
export async function POST(request: Request) {
  const limit = rateLimit(`checkout:${clientIp(request.headers)}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) return errorJson(429, "Too many attempts. Please wait a moment.");

  const body = (await readJson(request)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return errorJson(400, "Missing or invalid token");

  const outcome = await createCheckout(token);
  if (!outcome.ok) return errorJson(outcome.httpStatus, outcome.error);
  return json({ ok: true, url: outcome.url, mode: outcome.mode });
}
