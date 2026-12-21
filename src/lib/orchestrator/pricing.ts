import {
  CATEGORY_FEE_CENTS,
  CATEGORY_LABEL,
  PLAN_LABEL,
  PLAN_PRICE_CENTS,
  URGENT_SURCHARGE_CENTS,
  type Category,
  type Plan,
  type QuoteLineItem,
  type Urgency,
} from "@/lib/domain";

export type Quote = { currency: "USD"; totalCents: number; lineItems: QuoteLineItem[] };

/**
 * The automatic estimate shown to the customer on submission. The operator, or
 * Duet's `intake_quote` result, can replace it before the customer pays.
 */
export function buildQuote(input: { categories: Category[]; plan: Plan; urgency: Urgency }): Quote {
  const lineItems: QuoteLineItem[] = [];

  if (input.plan === "PAY_PER_TASK") {
    for (const category of input.categories) {
      lineItems.push({ label: CATEGORY_LABEL[category].en, amountCents: CATEGORY_FEE_CENTS[category] });
    }
    if (input.urgency === "URGENT" && !input.categories.includes("EMERGENCY")) {
      lineItems.push({ label: "Same-day priority handling", amountCents: URGENT_SURCHARGE_CENTS });
    }
  } else {
    lineItems.push({ label: PLAN_LABEL[input.plan], amountCents: PLAN_PRICE_CENTS[input.plan] });
  }

  return { currency: "USD", totalCents: sumLineItems(lineItems), lineItems };
}

export function sumLineItems(lineItems: QuoteLineItem[]): number {
  return lineItems.reduce((total, item) => total + item.amountCents, 0);
}

/** Price list handed to Duet so that it never has to invent a fee. */
export function priceList(): { code: string; label: string; amountCents: number }[] {
  return [
    ...(Object.keys(CATEGORY_FEE_CENTS) as Category[]).map((category) => ({
      code: category,
      label: CATEGORY_LABEL[category].en,
      amountCents: CATEGORY_FEE_CENTS[category],
    })),
    { code: "URGENT_SURCHARGE", label: "Same-day priority handling", amountCents: URGENT_SURCHARGE_CENTS },
    { code: "VIP_WEEKLY", label: PLAN_LABEL.VIP_WEEKLY, amountCents: PLAN_PRICE_CENTS.VIP_WEEKLY },
    { code: "VIP_MONTHLY", label: PLAN_LABEL.VIP_MONTHLY, amountCents: PLAN_PRICE_CENTS.VIP_MONTHLY },
  ];
}
