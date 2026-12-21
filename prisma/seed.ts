/**
 * Seeds nine demo requests. The first five are variations of one scenario (a
 * phone reservation at a Gangnam fine-dining restaurant plus a business
 * interpreter), each parked at a different point of the pipeline so every state
 * of the control tower has something to show. The last four are fresh requests
 * from the other service lines: clinic, shopping by DM, an emergency, a VIP stay.
 *
 * The seed drives the real intake, webhook, payment and approval functions, so
 * it also serves as an end-to-end check of the orchestration engine.
 *
 *   npm run db:seed            refuses to run if requests already exist
 *   npm run db:seed -- --reset wipes every request first
 *
 * Venue names, phone numbers and prices below are sample data, not real businesses.
 */
import "dotenv/config";

// A seed must never message a real person or charge a real card.
for (const key of ["RESEND_API_KEY", "NOTIFY_WEBHOOK_URL", "OPERATOR_WEBHOOK_URL", "STRIPE_SECRET_KEY"]) {
  delete process.env[key];
}

const DAY = 24 * 60 * 60 * 1000;

function kstDay(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() + offsetDays * DAY));
}

async function main() {
  const { db } = await import("../src/lib/db");
  const { createRequest } = await import("../src/lib/orchestrator/intake");
  const { ingestAgentResult } = await import("../src/lib/orchestrator/results");
  const ops = await import("../src/lib/orchestrator/operations");
  const { createCheckout, confirmMockPayment } = await import("../src/lib/payments");

  const reset = process.argv.includes("--reset");
  const existing = await db.request.count();
  if (existing > 0 && !reset) {
    console.log(`Database already has ${existing} request(s). Run "npm run db:seed -- --reset" to replace them.`);
    return;
  }
  if (reset) {
    await db.webhookReceipt.deleteMany();
    await db.request.deleteMany();
  }

  const must = async <T extends { ok: boolean }>(label: string, promise: Promise<T>): Promise<T> => {
    const outcome = await promise;
    if (!outcome.ok) throw new Error(`${label} failed: ${JSON.stringify(outcome)}`);
    return outcome;
  };

  const taskOf = async (requestId: string, agent: string, type: string, nth = 0) => {
    const tasks = await db.agentTask.findMany({ where: { requestId, agent, type }, orderBy: { createdAt: "asc" } });
    const task = tasks[nth];
    if (!task) throw new Error(`No ${agent} ${type} ticket #${nth} on ${requestId}`);
    return task;
  };

  const pay = async (publicToken: string) => {
    const checkout = await must("checkout", createCheckout(publicToken));
    await must("mock payment", confirmMockPayment((checkout as { url: string }).url.split("/").pop() ?? ""));
  };

  const duetIntake = async (requestId: string, dinnerAt: string, meetingAt: string) => {
    const task = await taskOf(requestId, "DUET", "intake_quote");
    await must(
      "duet intake",
      ingestAgentResult({
        taskId: task.id,
        agent: "DUET",
        status: "DONE",
        summary: "Fine-dining dinner in Gangnam plus a Korean-English interpreter for a business meeting; quote USD 58.",
        result: {
          understanding:
            "The customer wants a fine-dining table in Gangnam booked by phone and a business interpreter for a meeting the next day.",
          assumptions: ["A private room is preferred but not required."],
          clarifyingQuestions: ["Does anyone in the party have dietary restrictions?"],
          itinerary: [
            { at: dinnerAt, title: "Dinner, Gangnam", detail: "Fine dining, private room if available.", owner: "PICKLE" },
            { at: meetingAt, title: "Business meeting with interpreter", detail: "Consecutive interpreting, Korean-English, 2 hours.", owner: "MUSE" },
          ],
          quote: {
            currency: "USD",
            totalCents: 5800,
            lineItems: [
              { label: "Restaurant reservation", amountCents: 900 },
              { label: "Business interpreter & meetings", amountCents: 4900 },
            ],
          },
          passThroughEstimates: [{ label: "Interpreter fee, 2 hours (estimate)", minKrw: 200000, maxKrw: 400000 }],
          risks: ["Weekend fine-dining tables in Gangnam often need a deposit to hold."],
        },
      }),
    );
  };

  const grokResearch = async (requestId: string) => {
    const task = await taskOf(requestId, "GROK", "parallel_research");
    await must(
      "grok research",
      ingestAgentResult({
        taskId: task.id,
        agent: "GROK",
        status: "DONE",
        summary: "3 sample fine-dining options in Gangnam and 2 interpreter options; top restaurant pick takes phone bookings and has a private room.",
        result: {
          tracks: [
            {
              id: "dining",
              findings: [
                {
                  name: "샘플 한식 다이닝",
                  nameEn: "Sample Hansik Dining (demo data)",
                  category: "Modern Korean fine dining",
                  address: "서울 강남구 (샘플 주소)",
                  phone: "02-000-0000",
                  url: "https://example.com/sample-hansik",
                  priceMinKrw: 180000,
                  priceMaxKrw: 250000,
                  priceBasis: "dinner course per person (sample figure)",
                  bookingChannel: "Phone",
                  foreignerNotes: "English menu. Foreign cards accepted.",
                  why: "Private room and within the stated budget.",
                  confidence: "MEDIUM",
                },
              ],
              recommendation: "Sample Hansik Dining: the only option with a private room inside the budget.",
              caveats: ["Demo data. Not a real venue."],
            },
            {
              id: "business",
              findings: [
                {
                  name: "샘플 통역 스튜디오",
                  nameEn: "Sample Interpreting Studio (demo data)",
                  category: "Business interpreter, KO-EN consecutive",
                  address: null,
                  phone: "02-000-0001",
                  url: "https://example.com/sample-interpreting",
                  priceMinKrw: 250000,
                  priceMaxKrw: 350000,
                  priceBasis: "per 2-hour session (sample figure)",
                  bookingChannel: "Phone or email",
                  foreignerNotes: null,
                  why: "Sector experience matches the meeting topic.",
                  confidence: "MEDIUM",
                },
              ],
              recommendation: "Sample Interpreting Studio: closest subject-matter fit.",
              caveats: ["Demo data. Not a real provider."],
            },
          ],
          sources: ["https://example.com/sample-hansik", "https://example.com/sample-interpreting"],
        },
      }),
    );
  };

  const museSourcing = async (requestId: string) => {
    const task = await taskOf(requestId, "MUSE", "partner_sourcing");
    await must(
      "muse sourcing",
      ingestAgentResult({
        taskId: task.id,
        agent: "MUSE",
        status: "DONE",
        summary: "Shortlisted 2 sample Korean-English business interpreters for a 2-hour meeting in Gangnam; none is a desk partner yet.",
        result: {
          candidates: [
            {
              name: "Sample Interpreting Studio (demo data)",
              type: "Business interpreter (KO-EN, consecutive)",
              area: "Gangnam, Seoul",
              priceMinKrw: 250000,
              priceMaxKrw: 350000,
              priceBasis: "per 2-hour session (sample figure)",
              url: "https://example.com/sample-interpreting",
              partner: false,
              fit: "Experience in the customer's sector.",
              evidence: "Demo data. Not verified.",
              commissionNote: null,
            },
          ],
          recommendation: "Sample Interpreting Studio: closest subject-matter fit and within budget.",
          dm: null,
        },
      }),
    );
  };

  const pickleDone = async (requestId: string, nth: number, payload: { summary: string; result: Record<string, unknown> }) => {
    const type = "phone_reservation";
    const task = await taskOf(requestId, "PICKLE", type, nth);
    await must("approve", ops.approveAndDispatch(task.id));
    await must("pickle result", ingestAgentResult({ taskId: task.id, agent: "PICKLE", status: "DONE", ...payload }));
  };

  const dinnerResult = (dinnerAt: string, name: string, party: number) => ({
    summary: `Table for ${party} confirmed at Sample Hansik Dining for dinner under ${name}; KRW 100,000 deposit due 2 days before.`,
    result: {
      outcome: "CONFIRMED",
      venue: { name: "샘플 한식 다이닝 (demo data)", phone: "02-000-0000", address: "서울 강남구 (샘플 주소)" },
      reservation: {
        dateTime: dinnerAt,
        partySize: party,
        nameOnBooking: name,
        confirmationNumber: "SAMPLE-0001",
        contactPerson: "예약 담당 매니저",
        depositKrw: 100000,
        depositDueAt: null,
        cancellationPolicy: "이용 2일 전까지 전액 환불 (샘플)",
        notes: "룸 배정. 영어 메뉴판 있음.",
      },
      callLog: [{ at: new Date().toISOString(), durationSec: 214, note: "예약 확정, 조건 확인 및 되읽기 완료 (샘플)" }],
      alternatives: [],
      amountSpentKrw: 0,
    },
  });

  const base = { plan: "PAY_PER_TASK" as const, location: "Gangnam, Seoul" };

  // 1. New — just arrived, nothing touched yet.
  const one = await createRequest({
    ...base,
    customerName: "James Carter",
    contactChannel: "WHATSAPP",
    contactHandle: "+1 415 555 0100",
    language: "en",
    message:
      "I'm in Seoul for client meetings. Please book a fine dining restaurant in Gangnam for 4 people, private room if possible, and arrange a Korean-English interpreter for a 2-hour business meeting the next afternoon.",
    serviceDate: kstDay(9),
    serviceTime: "19:00",
    serviceDateEnd: kstDay(10),
    partySize: 4,
    budgetAmount: 800,
    budgetCurrency: "USD",
  });

  // 2. Quoted — Duet and Grok have reported, the quote is with the customer.
  const two = await createRequest({
    ...base,
    customerName: "Yuki Tanaka",
    contactChannel: "INSTAGRAM",
    contactHandle: "@yuki.tanaka.example",
    language: "ja",
    message:
      "江南の高級レストランで6名のディナーを電話予約していただけますか。翌日の商談のために日本語と韓国語のビジネス通訳もお願いしたいです。",
    serviceDate: kstDay(12),
    serviceTime: "18:30",
    serviceDateEnd: kstDay(13),
    partySize: 6,
    budgetAmount: 150000,
    budgetCurrency: "JPY",
  });
  await duetIntake(two.id, `${kstDay(12)}T18:30:00+09:00`, `${kstDay(13)}T14:00:00+09:00`);
  await grokResearch(two.id);
  await must("free plan", ops.regeneratePlan(two.id));
  await must("send quote", ops.sendQuote(two.id));

  // 3. Paid — research is in, the customer has paid, Pickle's calls wait for approval.
  const three = await createRequest({
    ...base,
    customerName: "Wei Chen",
    contactChannel: "EMAIL",
    contactHandle: "wei.chen@example.com",
    language: "zh",
    message: "请帮我电话预订江南区一家高级韩餐厅，周五晚上两位。另外周六上午的商务会议需要一位中韩翻译。",
    serviceDate: kstDay(6),
    serviceTime: "19:30",
    serviceDateEnd: kstDay(7),
    partySize: 2,
    budgetAmount: 600000,
    budgetCurrency: "KRW",
  });
  await duetIntake(three.id, `${kstDay(6)}T19:30:00+09:00`, `${kstDay(7)}T10:00:00+09:00`);
  await grokResearch(three.id);
  await museSourcing(three.id);
  await must("free plan", ops.regeneratePlan(three.id));
  await must("send quote", ops.sendQuote(three.id));
  await pay(three.publicToken);

  // 4. In progress — dinner is booked; the interpreter call came back needing a decision.
  const four = await createRequest({
    ...base,
    customerName: "Sophie Laurent",
    contactChannel: "EMAIL",
    contactHandle: "sophie.laurent@example.com",
    language: "en",
    message:
      "Could you reserve a fine dining restaurant in Gangnam for 3 on Thursday evening by phone, and find a Korean-English interpreter for our investor meeting on Friday at 10:00?",
    serviceDate: kstDay(4),
    serviceTime: "20:00",
    serviceDateEnd: kstDay(5),
    partySize: 3,
    budgetAmount: 500,
    budgetCurrency: "USD",
  });
  await duetIntake(four.id, `${kstDay(4)}T20:00:00+09:00`, `${kstDay(5)}T10:00:00+09:00`);
  await grokResearch(four.id);
  await museSourcing(four.id);
  await must("free plan", ops.regeneratePlan(four.id));
  await must("send quote", ops.sendQuote(four.id));
  await pay(four.publicToken);
  await pickleDone(four.id, 0, dinnerResult(`${kstDay(4)}T20:00:00+09:00`, "SOPHIE LAURENT", 3));
  const interpreterCall = await taskOf(four.id, "PICKLE", "phone_reservation", 1);
  await must("approve", ops.approveAndDispatch(interpreterCall.id));
  await must(
    "pickle needs input",
    ingestAgentResult({
      taskId: interpreterCall.id,
      agent: "PICKLE",
      status: "NEEDS_INPUT",
      summary: "First-choice interpreter is free only from 11:00, an hour after the meeting starts.",
      needsOperator: "Ask the customer whether the meeting can move to 11:00, or approve the second-choice interpreter.",
      result: {
        outcome: "ALTERNATIVE_OFFERED",
        venue: { name: "샘플 통역 스튜디오 (demo data)", phone: "02-000-0001", address: null },
        reservation: null,
        callLog: [{ at: new Date().toISOString(), durationSec: 187, note: "10시 불가, 11시부터 가능 (샘플)" }],
        alternatives: [{ dateTime: `${kstDay(5)}T11:00:00+09:00`, description: "Same interpreter from 11:00" }],
        amountSpentKrw: 0,
      },
    }),
  );

  // 5. Delivered — everything done, QA passed, briefing sent.
  const five = await createRequest({
    ...base,
    customerName: "Daniel Kim",
    contactChannel: "WHATSAPP",
    contactHandle: "+44 20 7946 0000",
    language: "en",
    message:
      "Please phone a fine dining restaurant in Gangnam and book dinner for 5 with a private room. I also need a business interpreter (Korean-English) for a contract meeting the following morning.",
    serviceDate: kstDay(2),
    serviceTime: "19:00",
    serviceDateEnd: kstDay(3),
    partySize: 5,
    budgetAmount: 1000,
    budgetCurrency: "USD",
  });
  const dinnerAt = `${kstDay(2)}T19:00:00+09:00`;
  const meetingAt = `${kstDay(3)}T10:00:00+09:00`;
  await duetIntake(five.id, dinnerAt, meetingAt);
  await grokResearch(five.id);
  await museSourcing(five.id);
  await must("free plan", ops.regeneratePlan(five.id));
  await must("send quote", ops.sendQuote(five.id));
  await pay(five.publicToken);
  await pickleDone(five.id, 0, dinnerResult(dinnerAt, "DANIEL KIM", 5));
  await pickleDone(five.id, 1, {
    summary: "Interpreter confirmed for the contract meeting, 10:00 to 12:00; KRW 300,000 payable to the interpreter on the day.",
    result: {
      outcome: "CONFIRMED",
      venue: { name: "샘플 통역 스튜디오 (demo data)", phone: "02-000-0001", address: null },
      reservation: {
        dateTime: meetingAt,
        partySize: 1,
        nameOnBooking: "DANIEL KIM",
        confirmationNumber: "SAMPLE-0002",
        contactPerson: "통역 코디네이터",
        depositKrw: null,
        depositDueAt: null,
        cancellationPolicy: "24시간 전까지 무료 취소 (샘플)",
        notes: "계약 분야 경험 통역사 배정.",
      },
      callLog: [{ at: new Date().toISOString(), durationSec: 242, note: "통역 일정 확정 (샘플)" }],
      alternatives: [],
      amountSpentKrw: 0,
    },
  });
  const finalQa = await taskOf(five.id, "DUET", "final_qa_briefing");
  await must(
    "duet final",
    ingestAgentResult({
      taskId: finalQa.id,
      agent: "DUET",
      status: "DONE",
      summary: "QA passed: both bookings match the request. Briefing drafted.",
      result: {
        qa: { passed: true, issues: [] },
        briefing: {
          language: "en",
          message: [
            "Hello Daniel,",
            "",
            `Both parts of your request ${five.code} are confirmed. (This is demo data.)`,
            "",
            "Dinner: table for 5 in a private room at Sample Hansik Dining, 19:00 KST, booked under DANIEL KIM. A KRW 100,000 deposit holds the table; cancellation is free until 2 days before.",
            "Address for your driver: 서울 강남구 (샘플 주소)",
            "",
            "Interpreter: Korean-English, the next morning from 10:00 to 12:00 KST. The fee of KRW 300,000 is paid to the interpreter on the day.",
            "",
            "If anything needs to change, reply to this message and we will take care of it.",
            "",
            "K-Concierge AI desk",
          ].join("\n"),
        },
        openItems: [],
      },
    }),
  );
  await must("send briefing", ops.sendBriefing(five.id));

  // 6–9. New requests from the other service lines, so every routing path has a live example:
  // clinic booking, shopping by Instagram DM, an urgent call, and a VIP stay with transport and a hotel.
  await createRequest({
    plan: "PAY_PER_TASK",
    customerName: "Olivia Bennett",
    contactChannel: "EMAIL",
    contactHandle: "olivia.bennett@example.com",
    language: "en",
    message:
      "I'm in Seoul on a business trip until next week. Please book a dermatology clinic in Gangnam for a laser toning consultation, with English-speaking staff if possible. Weekday afternoons work best.",
    serviceDate: kstDay(5),
    partySize: 1,
    budgetAmount: 300,
    budgetCurrency: "USD",
    location: "Gangnam, Seoul",
  });
  await createRequest(
    {
      plan: "PAY_PER_TASK",
      customerName: "Mei Lin",
      contactChannel: "INSTAGRAM",
      contactHandle: "@mei.lin.example",
      language: "zh",
      message: "可以帮我代购 Olive Young 的面膜和防晒霜吗？请在周五之前快递到我在明洞的酒店。",
      location: "Myeongdong, Seoul",
      budgetAmount: 200000,
      budgetCurrency: "KRW",
    },
    { source: "INSTAGRAM_DM" },
  );
  await createRequest({
    plan: "PAY_PER_TASK",
    customerName: "Lucas Meyer",
    contactChannel: "WHATSAPP",
    contactHandle: "+49 151 5550 0199",
    language: "en",
    message:
      "Urgent: I lost my wallet in a taxi from Incheon Airport about an hour ago. I paid by card and have the receipt. Can you call the taxi company and the lost and found for me?",
    location: "Hongdae, Seoul",
  });
  await createRequest({
    plan: "VIP_WEEKLY",
    customerName: "Hannah Schmidt",
    contactChannel: "EMAIL",
    contactHandle: "hannah.schmidt@example.com",
    language: "en",
    message:
      "I'm visiting Korea for a week for a trade show at COEX. I need KTX tickets from Seoul to Busan and back, a hotel near Haeundae for two nights, and a hair salon appointment in Seoul before the show.",
    serviceDate: kstDay(14),
    serviceDateEnd: kstDay(21),
    partySize: 2,
    budgetAmount: 2500,
    budgetCurrency: "EUR",
    location: "Seoul and Busan",
  });

  const rows = await db.request.findMany({ orderBy: { createdAt: "asc" }, select: { code: true, status: true, customerName: true } });
  console.log(`Seeded ${rows.length} demo requests:`);
  for (const row of rows) console.log(`  ${row.code}  ${row.status.padEnd(12)} ${row.customerName}`);
  void one;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
