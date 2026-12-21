import { AutoRefresh } from "@/components/admin/AutoRefresh";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppFrame } from "@/components/app/AppFrame";
import { CustomerNoteForm } from "@/components/app/CustomerNoteForm";
import { PayButton } from "@/components/app/PayButton";
import { answerWouldPay, sendCustomerNote } from "./actions";
import { Badge, Banner, Button, Card, Divider, HStack, Heading, Link, MetadataList, MetadataListItem, Skeleton, Step, Stepper, Text, VStack } from "@/components/ui";
import { db } from "@/lib/db";
import { planVenues } from "@/lib/orchestrator/plan-venues";
import { CATEGORY_LABEL, REQUEST_STATUS_LABEL, formatKst, formatMoney, parseJson, type Category, type QuoteLineItem, type RequestStatus } from "@/lib/domain";
import { affiliateLinks, paymentMode, pilotMode } from "@/lib/env";

export const metadata: Metadata = { title: "Your request", robots: { index: false, follow: false } };

/** Fee lines are stored in English; a Korean customer sees them in Korean. */
const KO_FEE_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.values(CATEGORY_LABEL).map((label) => [label.en, label.ko])),
  "Same-day priority handling": "당일 우선 처리",
};

const STEP_STATUS: RequestStatus[][] = [["PLANNED"], ["QUOTED"], ["PAID"], ["IN_PROGRESS", "REVIEW"], ["DELIVERED", "CLOSED"]];

/** The page follows the language the customer chose on the form: Korean, or English for everyone else. */
const COPY = {
  en: {
    steps: ["Received", "Free plan", "Go-ahead", "In progress", "Briefing sent"],
    status: Object.fromEntries(Object.entries(REQUEST_STATUS_LABEL).map(([key, value]) => [key, value.customer])) as Record<RequestStatus, string>,
    statusPilotPaid: "Thank you. Work is starting",
    plan: "Your free plan",
    free: "Free",
    planComing: ["Your free plan is on its way", "We are researching your options. There is nothing to pay until you ask us to act."],
    request: "Your request",
    service: "Service",
    date: "Date",
    notSet: "Not set",
    people: "People",
    stepsDone: "Steps complete",
    of: "of",
    received: "Received",
    feePaid: "Service fee",
    feeAsk: "Want us to do it?",
    paid: "Paid",
    estimate: "Estimate",
    deskFee: "Desk fee",
    notePaid: "Venue, provider and product costs are billed at cost and are not included.",
    noteAsk: "Optional. Pay only if you want us to make the call or the booking. Venue, provider and product costs are billed at cost.",
    notePilot: "We are running a free pilot, so this fee is waived. You pay the venue directly for what you order.",
    waived: "Waived during the pilot",
    confirming: "Your payment is being confirmed. This page updates when it is done.",
    payTest: "Go ahead and pay (test mode)",
    payFor: (fee: string) => `Go ahead for ${fee}`,
    goPilot: "Go ahead (free during the pilot)",
    briefing: "Your briefing",
    survey: (fee: string) => `One question: would you have paid ${fee} for this?`,
    surveyNote: "It is free either way. Your answer helps us decide whether to keep this service running.",
    yes: "Yes, I would",
    no: "No, I would not",
    thanks: "Thank you for your answer.",
    venues: "The places in your plan",
    venuesHint: "Open a map to see photos, the menu and reviews for yourself.",
    venueSite: "Website or booking page",
    venuePrice: "Price",
    venueBooking: "Booking",
    noteTitle: "Message the desk",
    noteHint: "Answer the questions in your plan here: a phone number the restaurant can reach, allergies, a fallback time. Please do not send passport or card numbers.",
    noteSend: "Send to the desk",
    noteSent: "Your messages",
    links: "Useful for your trip",
    linksNote: "These are partner links. We may earn a commission if you book through them, at no extra cost to you.",
  },
  ko: {
    steps: ["접수", "무료 플랜", "진행 요청", "진행 중", "안내 완료"],
    status: {
      PLANNED: "접수했습니다. 무료 플랜을 준비하고 있습니다",
      QUOTED: "무료 플랜이 준비됐습니다",
      PAID: "결제를 확인했습니다. 진행을 시작합니다",
      IN_PROGRESS: "진행 중입니다",
      REVIEW: "안내 전 마지막 확인 중입니다",
      DELIVERED: "완료했습니다. 최종 안내를 보냈습니다",
      CLOSED: "종료된 요청입니다",
      CANCELLED: "취소된 요청입니다",
    } as Record<RequestStatus, string>,
    statusPilotPaid: "감사합니다. 진행을 시작합니다",
    plan: "무료 플랜",
    free: "무료",
    planComing: ["무료 플랜을 준비하고 있습니다", "선택지를 조사하는 중입니다. 실행을 맡기기 전까지는 비용이 없습니다."],
    request: "요청 내용",
    service: "서비스",
    date: "날짜",
    notSet: "미정",
    people: "인원",
    stepsDone: "완료한 단계",
    of: "/",
    received: "접수",
    feePaid: "서비스 수수료",
    feeAsk: "저희에게 맡기시겠어요?",
    paid: "결제 완료",
    estimate: "예상 수수료",
    deskFee: "데스크 수수료",
    notePaid: "식당·업체에 내는 비용은 실비이며 포함되지 않습니다.",
    noteAsk: "선택 사항입니다. 전화나 예약을 맡기실 때만 결제합니다. 식당·업체에 내는 비용은 실비입니다.",
    notePilot: "시범 운영 기간이라 이 수수료는 받지 않습니다. 식당·업체 비용은 현장에서 직접 내시면 됩니다.",
    waived: "시범 기간 면제",
    confirming: "결제를 확인하고 있습니다. 완료되면 이 페이지가 바뀝니다.",
    payTest: "진행하고 결제하기 (테스트)",
    payFor: (fee: string) => `${fee} 결제하고 진행하기`,
    goPilot: "진행해 주세요 (시범 기간 무료)",
    briefing: "최종 안내",
    survey: (fee: string) => `한 가지만 여쭙니다. 이 서비스가 ${fee}였다면 이용하셨을까요?`,
    surveyNote: "어느 쪽이든 무료입니다. 답변은 서비스를 계속할지 정하는 데 씁니다.",
    yes: "네, 이용했을 겁니다",
    no: "아니요",
    thanks: "답변 감사합니다.",
    venues: "플랜에 나온 식당",
    venuesHint: "지도에서 사진, 메뉴, 리뷰를 직접 확인해 보세요.",
    venueSite: "공식 사이트·예약 페이지",
    venuePrice: "가격",
    venueBooking: "예약",
    noteTitle: "데스크에 전달하기",
    noteHint: "플랜의 질문에 여기로 답해 주세요: 식당이 연락할 전화번호, 알레르기, 대체 가능한 시간. 여권번호나 카드번호는 보내지 마세요.",
    noteSend: "데스크에 보내기",
    noteSent: "보내신 메시지",
    links: "함께 보면 좋은 정보",
    linksNote: "제휴 링크입니다. 이 링크로 예약하시면 저희가 수수료를 받을 수 있으며, 고객님의 비용은 같습니다.",
  },
};

export default function RequestPage(props: PageProps<"/r/[token]">) {
  return (
    <AppFrame subheading="Your request">
      <VStack gap={5} maxWidth={960} paddingBlock={4} className="mx-auto w-full">
        <Suspense
          fallback={
            <>
              <Skeleton height={56} />
              <Skeleton height={280} />
            </>
          }
        >
          <RequestView params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </VStack>
    </AppFrame>
  );
}

async function RequestView({ params, searchParams }: Pick<PageProps<"/r/[token]">, "params" | "searchParams">) {
  const { token } = await params;
  const { paid } = await searchParams;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();

  const request = await db.request.findUnique({
    where: { publicToken: token },
    include: {
      tasks: { select: { stage: true, status: true, type: true, result: true } },
      events: { where: { type: "CUSTOMER_NOTE" }, orderBy: { createdAt: "asc" }, select: { id: true, message: true } },
    },
  });
  if (!request) notFound();

  const status = request.status as RequestStatus;
  const notes = request.events;
  const venues = request.planSentAt ? planVenues(request.tasks) : [];
  const categories = parseJson<Category[]>(request.categories, ["GENERAL"]);
  const lineItems = parseJson<QuoteLineItem[]>(request.quoteLineItems, []);
  const lang = request.language === "ko" ? "ko" : "en";
  const t = COPY[lang];
  const pilot = pilotMode();
  const fee = formatMoney(request.quoteAmountCents, request.quoteCurrency);
  const currentStep = STEP_STATUS.findIndex((step) => step.includes(status));
  const links = affiliateLinks(lang);
  const core = request.tasks.filter((task) => task.stage <= 2 && task.status !== "CANCELLED");
  const finished = core.filter((task) => task.status === "DONE").length;
  const open = status !== "CANCELLED" && status !== "CLOSED";
  const isPaid = request.paymentStatus === "PAID";
  const planReady = request.planSentAt != null && Boolean(request.planDraft);
  // In the pilot the go-ahead only makes sense once the customer has a plan to go ahead with.
  const canPay = open && !isPaid && request.quoteAmountCents > 0 && status !== "PLANNED" && (!pilotMode() || planReady);
  const waived = pilot && (!isPaid || status !== "PLANNED");
  const delivered = request.briefingStatus === "SENT" && Boolean(request.briefingDraft);
  const justPaid = paid === "1" && !isPaid;

  return (
    <>
      {open && status !== "DELIVERED" && <AutoRefresh seconds={15} />}
      <VStack gap={1}>
        <Text type="label" color="secondary" hasTabularNumbers>
          {request.code}
        </Text>
        <Heading level={1}>{pilot && status === "PAID" ? t.statusPilotPaid : t.status[status]}</Heading>
      </VStack>

      {status !== "CANCELLED" && (
        <Stepper activeStep={Math.max(currentStep, 0)} label={lang === "ko" ? "진행 단계" : "Progress"}>
          {t.steps.map((label, index) => (
            <Step key={label} step={index} label={label} />
          ))}
        </Stepper>
      )}

      {planReady ? (
        <Card padding={5}>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Heading level={2}>{t.plan}</Heading>
              <Badge variant="success" label={t.free} />
            </HStack>
            <Text as="p" display="block">
              <span className="whitespace-pre-wrap break-words">{request.planDraft}</span>
            </Text>
          </VStack>
        </Card>
      ) : (
        open && !isPaid && <Banner status="info" title={t.planComing[0]} description={t.planComing[1]} collapsible={false} />
      )}

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card padding={5}>
          <VStack gap={4}>
            <Heading level={2}>{t.request}</Heading>
            <MetadataList>
              <MetadataListItem label={t.service}>{categories.map((category) => CATEGORY_LABEL[category][lang]).join(", ")}</MetadataListItem>
              <MetadataListItem label={t.date}>{request.serviceDate ? formatKst(request.serviceDate, request.serviceHasTime, lang) : t.notSet}</MetadataListItem>
              {request.partySize != null && <MetadataListItem label={t.people}>{request.partySize}</MetadataListItem>}
              <MetadataListItem label={t.stepsDone}>
                {finished} {t.of} {core.length}
              </MetadataListItem>
              <MetadataListItem label={t.received}>{formatKst(request.createdAt, true, lang)}</MetadataListItem>
            </MetadataList>
            <Divider />
            <Text as="p" display="block" color="secondary">
              <span className="whitespace-pre-wrap">{request.message}</span>
            </Text>
          </VStack>
        </Card>

        <Card padding={5}>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Heading level={2}>{isPaid ? t.feePaid : t.feeAsk}</Heading>
              {waived ? <Badge variant="success" label={t.waived} /> : isPaid && <Badge variant="success" label={t.paid} />}
            </HStack>
            <VStack gap={1.5}>
              {lineItems.map((item, index) => (
                <HStack key={`${item.label}-${index}`} hAlign="between" gap={3}>
                  <Text color="secondary">{lang === "ko" ? (KO_FEE_LABEL[item.label] ?? item.label) : item.label}</Text>
                  <Text hasTabularNumbers>{formatMoney(item.amountCents, request.quoteCurrency)}</Text>
                </HStack>
              ))}
            </VStack>
            <Divider />
            <HStack hAlign="between" vAlign="end" gap={3}>
              <Text type="label">{waived ? t.deskFee : isPaid ? t.paid : status === "PLANNED" ? t.estimate : t.deskFee}</Text>
              <Text type="display-3" hasTabularNumbers>
                {formatMoney(request.quoteAmountCents, request.quoteCurrency)}
              </Text>
            </HStack>
            <Text type="supporting" color="secondary">
              {waived ? t.notePilot : isPaid ? t.notePaid : t.noteAsk}
            </Text>
            {justPaid && <Banner status="info" title={t.confirming} />}
            {canPay && !justPaid && (
              <PayButton
                token={request.publicToken}
                label={pilot ? t.goPilot : paymentMode() === "mock" ? t.payTest : t.payFor(fee)}
              />
            )}
          </VStack>
        </Card>
      </div>

      {planReady && venues.length > 0 && (
        <Card padding={5}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={2}>{t.venues}</Heading>
              <Text color="secondary">{t.venuesHint}</Text>
            </VStack>
            {venues.map((venue, index) => (
              <VStack key={venue.name} gap={2}>
                {index > 0 && <Divider />}
                <Text type="label">
                  {venue.name}
                  {venue.nameEn && venue.nameEn !== venue.name ? ` · ${venue.nameEn}` : ""}
                </Text>
                {venue.address && <Text color="secondary">{venue.address}</Text>}
                {(venue.price || venue.booking) && (
                  <Text type="supporting" color="secondary">
                    {[venue.price && `${t.venuePrice}: ${venue.price}`, venue.booking && `${t.venueBooking}: ${venue.booking}`].filter(Boolean).join(" / ")}
                  </Text>
                )}
                <HStack gap={4} wrap="wrap">
                  <Link href={venue.naverMap} target="_blank" rel="noopener noreferrer">Naver Map</Link>
                  <Link href={venue.googleMap} target="_blank" rel="noopener noreferrer">Google Maps</Link>
                  {venue.url && (
                    <Link href={venue.url} target="_blank" rel="noopener noreferrer">
                      {t.venueSite}
                    </Link>
                  )}
                </HStack>
              </VStack>
            ))}
          </VStack>
        </Card>
      )}

      {open && planReady && (
        <Card padding={5}>
          <VStack gap={3}>
            <Heading level={2}>{t.noteTitle}</Heading>
            <Text color="secondary">{t.noteHint}</Text>
            {notes.length > 0 && (
              <VStack gap={1.5}>
                <Text type="label">{t.noteSent}</Text>
                {notes.map((note) => (
                  <Text key={note.id} as="p" display="block" color="secondary">
                    <span className="whitespace-pre-wrap break-words">{note.message.replace(/^고객 메시지: /, "")}</span>
                  </Text>
                ))}
              </VStack>
            )}
            <CustomerNoteForm token={request.publicToken} label={t.noteTitle} send={t.noteSend} action={sendCustomerNote} />
          </VStack>
        </Card>
      )}

      {delivered && (
        <Card padding={5}>
          <VStack gap={3}>
            <Heading level={2}>{t.briefing}</Heading>
            <Text as="p" display="block">
              <span className="whitespace-pre-wrap">{request.briefingDraft}</span>
            </Text>
          </VStack>
        </Card>
      )}

      {delivered && pilot && request.quoteAmountCents > 0 && (
        <Card padding={5}>
          {request.wouldPay ? (
            <Text>{t.thanks}</Text>
          ) : (
            <VStack gap={3}>
              <Heading level={2}>{t.survey(fee)}</Heading>
              <Text color="secondary">{t.surveyNote}</Text>
              <form action={answerWouldPay}>
                <input type="hidden" name="token" value={request.publicToken} />
                <HStack gap={2} wrap="wrap">
                  <Button type="submit" name="answer" value="YES" label={t.yes} variant="primary" />
                  <Button type="submit" name="answer" value="NO" label={t.no} />
                </HStack>
              </form>
            </VStack>
          )}
        </Card>
      )}

      {links.length > 0 && (status !== "PLANNED" || isPaid) && (
        <Card padding={5}>
          <VStack gap={3}>
            <Heading level={2}>{t.links}</Heading>
            <VStack gap={1.5}>
              {links.map((link) => (
                <Link key={link.url} href={link.url} target="_blank" rel="sponsored noopener noreferrer">
                  {link.label}
                </Link>
              ))}
            </VStack>
            <Text type="supporting" color="secondary">
              {t.linksNote}
            </Text>
          </VStack>
        </Card>
      )}
    </>
  );
}
