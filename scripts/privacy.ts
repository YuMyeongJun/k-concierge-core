/**
 * Personal-data housekeeping for the operator.
 *
 *   npx tsx --conditions=react-server scripts/privacy.ts export KC-261221-ABCD   print everything held about one request (access request)
 *   npx tsx --conditions=react-server scripts/privacy.ts erase  KC-261221-ABCD   erase one request's personal data (erasure request)
 *   npx tsx --conditions=react-server scripts/privacy.ts purge [--days 180]      erase every request closed, delivered or cancelled longer ago than that
 *   add --dry-run to erase or purge to see what would change
 *
 * Erasing keeps the request row, its code, status, amounts and payment records
 * (needed for bookkeeping) and overwrites everything that identifies the person
 * or repeats what they wrote: name, contact, request text, plans, briefings,
 * operator notes, agent results, timeline text and queued messages. The tracking
 * link stops working because its token is replaced.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";

const ERASED = "[erased]";

async function main() {
  const { db } = await import("../src/lib/db");
  const [command, ...rest] = process.argv.slice(2);
  const dryRun = rest.includes("--dry-run");
  const code = rest.find((arg) => /^KC-/.test(arg));

  const erase = async (id: string) => {
    await db.$transaction([
      db.request.update({
        where: { id },
        data: {
          customerName: ERASED,
          contactHandle: ERASED,
          message: ERASED,
          location: null,
          planDraft: null,
          briefingDraft: null,
          operatorNotes: null,
          publicToken: `erased_${randomBytes(18).toString("base64url")}`,
        },
      }),
      db.agentTask.updateMany({ where: { requestId: id }, data: { result: null, resultSummary: null, needsOperator: null, params: "{}" } }),
      db.notification.deleteMany({ where: { requestId: id } }),
      db.requestEvent.deleteMany({ where: { requestId: id } }),
      db.requestEvent.create({ data: { requestId: id, type: "PERSONAL_DATA_ERASED", actor: "OPERATOR", message: "개인정보를 삭제했습니다." } }),
    ]);
  };

  if (command === "export" && code) {
    const request = await db.request.findUnique({ where: { code }, include: { tasks: true, events: true, notifications: true, payments: true } });
    if (!request) throw new Error(`No request ${code}`);
    console.log(JSON.stringify(request, null, 2));
    return;
  }

  if (command === "erase" && code) {
    const request = await db.request.findUnique({ where: { code }, select: { id: true, status: true, customerName: true } });
    if (!request) throw new Error(`No request ${code}`);
    if (request.customerName === ERASED) return console.log(`${code}: already erased`);
    if (!dryRun) await erase(request.id);
    console.log(`${code} (${request.status}): ${dryRun ? "would erase" : "erased"}`);
    return;
  }

  if (command === "purge") {
    const daysArg = rest[rest.indexOf("--days") + 1];
    const days = rest.includes("--days") ? Number(daysArg) : 180;
    if (!Number.isInteger(days) || days < 1) throw new Error("--days needs a whole number of days");
    const before = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const due = await db.request.findMany({
      where: { status: { in: ["DELIVERED", "CLOSED", "CANCELLED"] }, updatedAt: { lt: before }, customerName: { not: ERASED } },
      select: { id: true, code: true, status: true },
    });
    for (const request of due) {
      if (!dryRun) await erase(request.id);
      console.log(`${request.code} (${request.status}): ${dryRun ? "would erase" : "erased"}`);
    }
    console.log(`${due.length} request(s) finished more than ${days} days ago${dryRun ? " (dry run)" : ""}.`);
    return;
  }

  console.log("Usage: privacy.ts export <code> | erase <code> [--dry-run] | purge [--days N] [--dry-run]");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
