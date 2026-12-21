import { Suspense } from "react";
import { Button, Skeleton, VStack } from "@/components/ui";
import { PLANS, isOneOf, type Plan } from "@/lib/domain";
import { pilotMode } from "@/lib/env";
import { dictionaries, type Locale } from "@/lib/i18n";
import { AppFrame } from "./AppFrame";
import { RequestApp } from "./RequestApp";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The request app screen, shared by the English and Korean routes. */
export function RequestScreen({ locale, searchParams }: { locale: Locale; searchParams: Search }) {
  const other = locale === "en" ? { href: "/ko/request", label: "한국어" } : { href: "/request", label: "English" };
  return (
    <AppFrame homeHref={locale === "en" ? "/" : "/ko"} end={<Button label={other.label} variant="ghost" href={other.href} />}>
      <Suspense
        fallback={
          <VStack gap={4} maxWidth={1040} className="mx-auto w-full" paddingBlock={4}>
            <Skeleton height={48} />
            <Skeleton height={320} />
          </VStack>
        }
      >
        <WithPlan locale={locale} searchParams={searchParams} />
      </Suspense>
    </AppFrame>
  );
}

async function WithPlan({ locale, searchParams }: { locale: Locale; searchParams: Search }) {
  const { plan } = await searchParams;
  const initialPlan: Plan = typeof plan === "string" && isOneOf(PLANS, plan) ? plan : "PAY_PER_TASK";
  return <RequestApp locale={locale} t={dictionaries[locale].request} initialPlan={initialPlan} pilot={pilotMode()} />;
}
