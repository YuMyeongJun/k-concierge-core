import { connection } from "next/server";
import { db } from "@/lib/db";
import { paymentMode } from "@/lib/env";

/** GET /api/health — liveness and database check for load balancers and uptime monitors. */
export async function GET() {
  await connection();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, database: "up", payments: paymentMode() });
  } catch {
    return Response.json({ ok: false, database: "down" }, { status: 503 });
  }
}
