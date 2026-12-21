import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppFrame } from "@/components/app/AppFrame";
import { Banner, Button, Card, HStack, Heading, MetadataList, MetadataListItem, Skeleton, Text, VStack } from "@/components/ui";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/domain";
import { paymentMode } from "@/lib/env";
import { payMock } from "./actions";

export const metadata: Metadata = { title: "Test payment", robots: { index: false, follow: false } };

/** Stand-in checkout page used while Stripe is not configured. No card is involved. */
export default function MockPayPage(props: PageProps<"/pay/mock/[ref]">) {
  return (
    <AppFrame subheading="Checkout">
      <VStack gap={4} maxWidth={520} paddingBlock={6} className="mx-auto w-full">
        <Suspense fallback={<Skeleton height={320} />}>
          <MockCheckout params={props.params} />
        </Suspense>
      </VStack>
    </AppFrame>
  );
}

async function MockCheckout({ params }: Pick<PageProps<"/pay/mock/[ref]">, "params">) {
  const { ref } = await params;
  if (paymentMode() !== "mock" || !/^mock_[a-f0-9]{24}$/.test(ref)) notFound();

  const payment = await db.payment.findUnique({
    where: { providerRef: ref },
    include: { request: { select: { code: true, publicToken: true } } },
  });
  if (!payment) notFound();

  return (
    <>
      <Banner status="info" title="Test mode" description="Stripe is not connected, so no card is charged. This page stands in for checkout." collapsible={false} />
      <Card padding={5}>
        <VStack gap={4}>
          <Heading level={1}>Test payment</Heading>
          <Text type="display-2" hasTabularNumbers>
            {formatMoney(payment.amountCents, payment.currency)}
          </Text>
          <MetadataList>
            <MetadataListItem label="Request">{payment.request.code}</MetadataListItem>
            <MetadataListItem label="Status">
              {payment.status === "PAID" ? "Paid" : payment.status === "PENDING" ? "Waiting for payment" : "No longer valid"}
            </MetadataListItem>
          </MetadataList>
          <HStack gap={2} wrap="wrap">
            {payment.status === "PENDING" && (
              <form action={payMock}>
                <input type="hidden" name="ref" value={ref} />
                <Button label="Complete test payment" variant="primary" size="lg" type="submit" />
              </form>
            )}
            <Button label="Back to my request" size="lg" href={`/r/${payment.request.publicToken}`} />
          </HStack>
        </VStack>
      </Card>
    </>
  );
}
