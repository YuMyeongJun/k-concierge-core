import { AutoRefresh } from "@/components/admin/AutoRefresh";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppFrame } from "@/components/app/AppFrame";
import { PayButton } from "@/components/app/PayButton";
import { Badge, Banner, Card, Divider, HStack, Heading, MetadataList, MetadataListItem, Skeleton, Step, Stepper, Text, VStack } from "@/components/ui";
import { db } from "@/lib/db";
import { CATEGORY_LABEL, REQUEST_STATUS_LABEL, formatKst, formatMoney, parseJson, type Category, type QuoteLineItem, type RequestStatus } from "@/lib/domain";
import { paymentMode } from "@/lib/env";

export const metadata: Metadata = { title: "Your request", robots: { index: false, follow: false } };

const STEPS: { status: RequestStatus[]; label: string }[] = [
  { status: ["PLANNED"], label: "Received" },
  { status: ["QUOTED"], label: "Free plan" },
  { status: ["PAID"], label: "Paid" },
  { status: ["IN_PROGRESS", "REVIEW"], label: "In progress" },
  { status: ["DELIVERED", "CLOSED"], label: "Briefing sent" },
];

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
    include: { tasks: { select: { stage: true, status: true } } },
  });
  if (!request) notFound();

  const status = request.status as RequestStatus;
  const categories = parseJson<Category[]>(request.categories, ["GENERAL"]);
  const lineItems = parseJson<QuoteLineItem[]>(request.quoteLineItems, []);
  const currentStep = STEPS.findIndex((step) => step.status.includes(status));
  const core = request.tasks.filter((task) => task.stage <= 2 && task.status !== "CANCELLED");
  const finished = core.filter((task) => task.status === "DONE").length;
  const open = status !== "CANCELLED" && status !== "CLOSED";
  const isPaid = request.paymentStatus === "PAID";
  const planReady = request.planSentAt != null && Boolean(request.planDraft);
  const canPay = open && !isPaid && request.quoteAmountCents > 0 && status !== "PLANNED";
  const justPaid = paid === "1" && !isPaid;

  return (
    <>
      {open && status !== "DELIVERED" && <AutoRefresh seconds={15} />}
      <VStack gap={1}>
        <Text type="label" color="secondary" hasTabularNumbers>
          {request.code}
        </Text>
        <Heading level={1}>{REQUEST_STATUS_LABEL[status].customer}</Heading>
      </VStack>

      {status !== "CANCELLED" && (
        <Stepper activeStep={Math.max(currentStep, 0)} label="Progress">
          {STEPS.map((step, index) => (
            <Step key={step.label} step={index} label={step.label} />
          ))}
        </Stepper>
      )}

      {planReady ? (
        <Card padding={5}>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Heading level={2}>Your free plan</Heading>
              <Badge variant="success" label="Free" />
            </HStack>
            <Text as="p" display="block">
              <span className="whitespace-pre-wrap break-words">{request.planDraft}</span>
            </Text>
          </VStack>
        </Card>
      ) : (
        open && !isPaid && <Banner status="info" title="Your free plan is on its way" description="We are researching your options. There is nothing to pay until you ask us to act." collapsible={false} />
      )}

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Your request</Heading>
            <MetadataList>
              <MetadataListItem label="Service">{categories.map((category) => CATEGORY_LABEL[category].en).join(", ")}</MetadataListItem>
              <MetadataListItem label="Date">{request.serviceDate ? formatKst(request.serviceDate, request.serviceHasTime) : "Not set"}</MetadataListItem>
              {request.partySize != null && <MetadataListItem label="People">{request.partySize}</MetadataListItem>}
              <MetadataListItem label="Steps complete">
                {finished} of {core.length}
              </MetadataListItem>
              <MetadataListItem label="Received">{formatKst(request.createdAt)}</MetadataListItem>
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
              <Heading level={2}>{isPaid ? "Service fee" : "Want us to do it?"}</Heading>
              {isPaid && <Badge variant="success" label="Paid" />}
            </HStack>
            <VStack gap={1.5}>
              {lineItems.map((item, index) => (
                <HStack key={`${item.label}-${index}`} hAlign="between" gap={3}>
                  <Text color="secondary">{item.label}</Text>
                  <Text hasTabularNumbers>{formatMoney(item.amountCents, request.quoteCurrency)}</Text>
                </HStack>
              ))}
            </VStack>
            <Divider />
            <HStack hAlign="between" vAlign="end" gap={3}>
              <Text type="label">{isPaid ? "Paid" : status === "PLANNED" ? "Estimate" : "Desk fee"}</Text>
              <Text type="display-3" hasTabularNumbers>
                {formatMoney(request.quoteAmountCents, request.quoteCurrency)}
              </Text>
            </HStack>
            <Text type="supporting" color="secondary">
              {isPaid
                ? "Venue, provider and product costs are billed at cost and are not included."
                : "Optional. Pay only if you want us to make the call or the booking. Venue, provider and product costs are billed at cost."}
            </Text>
            {justPaid && <Banner status="info" title="Your payment is being confirmed. This page updates when it is done." />}
            {canPay && !justPaid && (
              <PayButton
                token={request.publicToken}
                label={paymentMode() === "mock" ? "Go ahead and pay (test mode)" : `Go ahead for ${formatMoney(request.quoteAmountCents, request.quoteCurrency)}`}
              />
            )}
          </VStack>
        </Card>
      </div>

      {request.briefingStatus === "SENT" && request.briefingDraft && (
        <Card padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Your briefing</Heading>
            <Text as="p" display="block">
              <span className="whitespace-pre-wrap">{request.briefingDraft}</span>
            </Text>
          </VStack>
        </Card>
      )}
    </>
  );
}
