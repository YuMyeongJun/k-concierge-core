"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { kickAutopilot } from "@/lib/orchestrator/kick";
import { confirmMockPayment } from "@/lib/payments";

/** Completes a test payment. Only works while Stripe is not configured. */
export async function payMock(formData: FormData): Promise<void> {
  const ref = String(formData.get("ref") ?? "");
  const payment = await db.payment.findUnique({
    where: { providerRef: ref },
    include: { request: { select: { publicToken: true } } },
  });
  if (!payment) throw new Error("Unknown payment");

  const outcome = await confirmMockPayment(ref);
  if (!outcome.ok) throw new Error(outcome.error ?? "Payment failed");
  kickAutopilot(payment.requestId);
  redirect(`/r/${payment.request.publicToken}`);
}
