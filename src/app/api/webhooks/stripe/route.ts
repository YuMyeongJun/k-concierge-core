import { stripeSecretKey, stripeWebhookSecret } from "@/lib/env";
import { errorJson, json } from "@/lib/http";
import { getStripe, markPaymentPaid } from "@/lib/payments";
import { db } from "@/lib/db";
import { kickAutopilot } from "@/lib/orchestrator/kick";

/**
 * POST /api/webhooks/stripe — Stripe reports the outcome of a Checkout Session.
 * The signature is verified against STRIPE_WEBHOOK_SECRET using the raw body.
 */
export async function POST(request: Request) {
  const secret = stripeWebhookSecret();
  if (!stripeSecretKey() || !secret) return errorJson(503, "Stripe is not configured on the server");

  const signature = request.headers.get("stripe-signature");
  if (!signature) return errorJson(400, "Missing Stripe signature");

  const raw = await request.text();
  let event;
  try {
    event = await getStripe().webhooks.constructEventAsync(raw, signature, secret);
  } catch {
    return errorJson(400, "Invalid Stripe signature");
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      // "completed" also fires for delayed payment methods that have not settled yet.
      if (session.payment_status !== "paid") break;
      const outcome = await markPaymentPaid(session.id, { amountCents: session.amount_total });
      if (outcome.ok && !outcome.alreadyPaid) {
        const paid = await db.payment.findUnique({ where: { providerRef: session.id }, select: { requestId: true } });
        kickAutopilot(paid?.requestId);
      }
      if (!outcome.ok) {
        console.error(`[webhooks/stripe] ${session.id}: ${outcome.error}`);
        // Unknown session or amount mismatch will not fix itself on retry; acknowledge and investigate.
      }
      break;
    }
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed": {
      const session = event.data.object;
      const payment = await db.payment.findUnique({ where: { providerRef: session.id } });
      if (payment?.status === "PENDING") {
        await db.payment.update({
          where: { id: payment.id },
          data: { status: event.type === "checkout.session.expired" ? "EXPIRED" : "FAILED" },
        });
        const stillOpen = await db.payment.count({ where: { requestId: payment.requestId, status: "PENDING" } });
        if (stillOpen === 0) {
          await db.request.updateMany({
            where: { id: payment.requestId, paymentStatus: "PENDING" },
            data: { paymentStatus: "UNPAID" },
          });
        }
      }
      break;
    }
    default:
      break;
  }

  return json({ received: true });
}
