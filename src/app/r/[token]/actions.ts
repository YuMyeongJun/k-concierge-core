"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { alertOperator } from "@/lib/notify";
import { logEvent } from "@/lib/orchestrator/lifecycle";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** Pilot survey: the customer says whether they would have paid the quoted fee. One answer per request. */
export async function answerWouldPay(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const answer = String(formData.get("answer") ?? "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token) || (answer !== "YES" && answer !== "NO")) return;
  await db.request.updateMany({ where: { publicToken: token, wouldPay: null, briefingStatus: "SENT" }, data: { wouldPay: answer, wouldPayAt: new Date() } });
  refresh();
}

/** The customer's answer to the desk's questions (a phone number for the venue, allergies, a fallback time). */
export async function sendCustomerNote(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token) || note.length < 2) return;
  if (!rateLimit(`note:${clientIp(await headers())}`, 6, 10 * 60 * 1000).allowed) return;
  const request = await db.request.findUnique({ where: { publicToken: token }, select: { id: true, code: true, status: true } });
  if (!request || request.status === "CANCELLED" || request.status === "CLOSED") return;
  await logEvent({ requestId: request.id, type: "CUSTOMER_NOTE", actor: "CUSTOMER", message: `고객 메시지: ${note}` });
  await alertOperator(`[K-Concierge] ${request.code}: 고객이 메시지를 남겼습니다.`);
  refresh();
}
