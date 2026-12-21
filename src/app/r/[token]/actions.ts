"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";

/** Pilot survey: the customer says whether they would have paid the quoted fee. One answer per request. */
export async function answerWouldPay(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const answer = String(formData.get("answer") ?? "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token) || (answer !== "YES" && answer !== "NO")) return;
  await db.request.updateMany({ where: { publicToken: token, wouldPay: null, briefingStatus: "SENT" }, data: { wouldPay: answer, wouldPayAt: new Date() } });
  refresh();
}
