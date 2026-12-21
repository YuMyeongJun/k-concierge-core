import "server-only";
import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { formatMoney, parseJson, type QuoteLineItem, type RequestStatus } from "@/lib/domain";
import { goAheadMessage } from "@/lib/customer-messages";
import { appUrl, paymentMode, pilotMode, stripeSecretKey, trackingUrl } from "@/lib/env";
import { alertOperator, notifyCustomer } from "@/lib/notify";
import { logEvent } from "@/lib/orchestrator/lifecycle";
import { canMoveRequest } from "@/lib/orchestrator/state-machine";

/**
 * Payments. With STRIPE_SECRET_KEY set, checkout runs on Stripe Checkout and is
 * confirmed by the signed Stripe webhook. Without it, the app runs in mock mode:
 * the same flow against a local test page, so the desk can be exercised end to
 * end with no Stripe account.
 */

/** Stripe Checkout Sessions expire after 24 hours; stop reusing one well before that. */
const REUSE_WINDOW_MS = 20 * 60 * 60 * 1000;

let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  const key = stripeSecretKey();
  if (!key) throw new Error("Stripe is not configured");
  stripeClient ??= new Stripe(key);
  return stripeClient;
}

export type CheckoutOutcome =
  | { ok: true; url: string; mode: "stripe" | "mock" | "pilot" }
  | { ok: false; httpStatus: 404 | 409 | 502; error: string };

export async function createCheckout(publicToken: string): Promise<CheckoutOutcome> {
  const request = await db.request.findUnique({ where: { publicToken } });
  if (!request) return { ok: false, httpStatus: 404, error: "Request not found" };
  if (request.paymentStatus === "PAID") return { ok: false, httpStatus: 409, error: "This request is already paid" };
  if (request.status === "CANCELLED" || request.status === "CLOSED") {
    return { ok: false, httpStatus: 409, error: "This request is no longer open" };
  }
  if (request.quoteAmountCents <= 0) return { ok: false, httpStatus: 409, error: "There is nothing to pay yet" };

  const lineItems = parseJson<QuoteLineItem[]>(request.quoteLineItems, []);
  const returnUrl = trackingUrl(request.publicToken);

  // Pilot: no money changes hands. The click is recorded as a go-ahead at the quoted fee.
  if (pilotMode()) {
    if (!request.planSentAt) return { ok: false, httpStatus: 409, error: "Your plan is not ready yet" };
    const providerRef = `pilot_${randomBytes(12).toString("hex")}`;
    await db.payment.create({
      data: { requestId: request.id, provider: "PILOT", providerRef, amountCents: request.quoteAmountCents, currency: request.quoteCurrency, checkoutUrl: returnUrl },
    });
    const started = await markPaymentPaid(providerRef);
    if (!started.ok) return { ok: false, httpStatus: 409, error: started.error ?? "Could not start" };
    return { ok: true, url: returnUrl, mode: "pilot" };
  }
  const mode = paymentMode();

  // Reuse an open checkout for the same amount so a second click cannot create a second charge.
  const open = await db.payment.findFirst({
    where: {
      requestId: request.id,
      status: "PENDING",
      provider: mode === "mock" ? "MOCK" : "STRIPE",
      amountCents: request.quoteAmountCents,
      createdAt: { gt: new Date(Date.now() - REUSE_WINDOW_MS) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (open?.checkoutUrl) return { ok: true, url: open.checkoutUrl, mode };

  if (mode === "mock") {
    const providerRef = `mock_${randomBytes(12).toString("hex")}`;
    const url = `${appUrl()}/pay/mock/${providerRef}`;
    await db.payment.create({
      data: {
        requestId: request.id,
        provider: "MOCK",
        providerRef,
        amountCents: request.quoteAmountCents,
        currency: request.quoteCurrency,
        checkoutUrl: url,
      },
    });
    await db.request.updateMany({ where: { id: request.id, paymentStatus: "UNPAID" }, data: { paymentStatus: "PENDING" } });
    return { ok: true, url, mode: "mock" };
  }

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      client_reference_id: request.id,
      metadata: { requestId: request.id, requestCode: request.code },
      ...(request.contactChannel === "EMAIL" ? { customer_email: request.contactHandle } : {}),
      line_items: (lineItems.length > 0
        ? lineItems
        : [{ label: `K-Concierge request ${request.code}`, amountCents: request.quoteAmountCents }]
      ).map((item) => ({
        quantity: 1,
        price_data: {
          currency: request.quoteCurrency.toLowerCase(),
          unit_amount: item.amountCents,
          product_data: { name: item.label },
        },
      })),
      success_url: `${returnUrl}?paid=1`,
      cancel_url: returnUrl,
    });
    if (!session.url) return { ok: false, httpStatus: 502, error: "Stripe did not return a checkout URL" };

    await db.payment.create({
      data: {
        requestId: request.id,
        provider: "STRIPE",
        providerRef: session.id,
        amountCents: session.amount_total ?? request.quoteAmountCents,
        currency: request.quoteCurrency,
        checkoutUrl: session.url,
      },
    });
    await db.request.updateMany({ where: { id: request.id, paymentStatus: "UNPAID" }, data: { paymentStatus: "PENDING" } });
    return { ok: true, url: session.url, mode: "stripe" };
  } catch (error) {
    console.error("[payments] Stripe checkout failed", error);
    return { ok: false, httpStatus: 502, error: "Could not start checkout. Please try again." };
  }
}

/**
 * Marks a payment as paid and unlocks the request. Idempotent: Stripe retries
 * webhooks, and a repeated call for a payment that is already PAID does nothing.
 */
export async function markPaymentPaid(
  providerRef: string,
  confirmed: { amountCents?: number | null } = {},
): Promise<{ ok: boolean; alreadyPaid?: boolean; error?: string }> {
  const payment = await db.payment.findUnique({ where: { providerRef }, include: { request: true } });
  if (!payment) return { ok: false, error: "Unknown payment" };
  if (payment.status === "PAID") return { ok: true, alreadyPaid: true };
  if (payment.status !== "PENDING") return { ok: false, error: `Payment is ${payment.status.toLowerCase()}, not pending` };
  if (confirmed.amountCents != null && confirmed.amountCents !== payment.amountCents) {
    return { ok: false, error: `Amount mismatch: expected ${payment.amountCents}, got ${confirmed.amountCents}` };
  }

  const claimed = await db.payment.updateMany({
    where: { id: payment.id, status: "PENDING" },
    data: { status: "PAID", paidAt: new Date() },
  });
  if (claimed.count === 0) return { ok: true, alreadyPaid: true };

  const request = payment.request;
  const status = request.status as RequestStatus;
  await db.request.update({
    where: { id: request.id },
    data: {
      paymentStatus: "PAID",
      // A request already being worked on keeps its place; only waiting requests move to PAID.
      ...((status === "PLANNED" || status === "QUOTED") && canMoveRequest(status, "PAID") ? { status: "PAID" } : {}),
    },
  });
  await logEvent({
    requestId: request.id,
    type: "PAYMENT_RECEIVED",
    actor: "CUSTOMER",
    message:
      payment.provider === "PILOT"
        ? `고객이 진행을 요청했습니다 (시범 운영 무료, 정가 ${formatMoney(payment.amountCents, payment.currency)}).`
        : `결제 ${formatMoney(payment.amountCents, payment.currency)} 확인 (${payment.provider === "MOCK" ? "모의 결제" : "Stripe"}).`,
  });
  await alertOperator(`[K-Concierge] ${request.code}: 고객이 진행을 요청했습니다. 예약을 실행해 주세요.`);
  await notifyCustomer(
    request.id,
    "PAYMENT",
    goAheadMessage({
      language: request.language,
      name: request.customerName,
      code: request.code,
      url: trackingUrl(request.publicToken),
      pilot: payment.provider === "PILOT",
      amount: formatMoney(payment.amountCents, payment.currency),
    }),
  );
  return { ok: true };
}

/** Confirms a mock payment. Refuses to run when real payments are configured. */
export async function confirmMockPayment(providerRef: string): Promise<{ ok: boolean; error?: string }> {
  if (paymentMode() !== "mock") return { ok: false, error: "Mock payments are disabled" };
  if (!providerRef.startsWith("mock_")) return { ok: false, error: "Not a mock payment" };
  return markPaymentPaid(providerRef);
}

/**
 * Voids every open checkout for a request, so the quote can change safely.
 * A Stripe session is expired on Stripe first; if that fails (for example
 * because the customer just paid), nothing is voided.
 */
export async function voidPendingCheckouts(requestId: string): Promise<{ ok: boolean; error?: string }> {
  const pending = await db.payment.findMany({ where: { requestId, status: "PENDING" } });
  for (const payment of pending) {
    if (payment.provider === "STRIPE") {
      try {
        await getStripe().checkout.sessions.expire(payment.providerRef);
      } catch (error) {
        console.error("[payments] could not expire Stripe session", error);
        return { ok: false, error: "A Stripe checkout for this request could not be cancelled. It may have just been paid." };
      }
    }
    await db.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "EXPIRED" } });
  }
  await db.request.updateMany({ where: { id: requestId, paymentStatus: "PENDING" }, data: { paymentStatus: "UNPAID" } });
  return { ok: true };
}
