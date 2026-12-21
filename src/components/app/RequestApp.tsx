"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TimeInput } from "@astryxdesign/core/TimeInput";
import { ArrowLeft, ArrowRight, CircleCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { KoreanUi } from "./KoreanUi";
import {
  AGENT_META,
  CATEGORIES,
  CATEGORY_LABEL,
  CONTACT_CHANNELS,
  CONTACT_LABEL,
  CURRENCIES,
  LANGUAGES,
  LANGUAGE_LABEL,
  formatMoney,
  kstDate,
  type Category,
  type ContactChannel,
  type Language,
  type Plan,
} from "@/lib/domain";
import type { Dictionary, Locale } from "@/lib/i18n";
import { classifyRequest } from "@/lib/orchestrator/classifier";
import { planTasks } from "@/lib/orchestrator/planner";
import { buildQuote } from "@/lib/orchestrator/pricing";
import { privacyCopy } from "@/lib/privacy-copy";
import { fieldErrors, webRequestSchema } from "@/lib/validation";

type Copy = Dictionary["request"];

type FormState = {
  message: string;
  language: Language;
  category: Category | "";
  serviceDate: string;
  serviceTime: string;
  partySize: string;
  budgetAmount: string;
  budgetCurrency: (typeof CURRENCIES)[number];
  location: string;
  plan: Plan;
  customerName: string;
  contactChannel: ContactChannel;
  contactHandle: string;
  privacyConsent: boolean;
  /** Honeypot. People never see or fill it. */
  website: string;
};

/** Which step each field is asked on, so a validation error can send the customer back to it. */
const STEP_FIELDS: (keyof FormState)[][] = [
  ["message", "language", "category"],
  ["serviceDate", "serviceTime", "partySize", "budgetAmount", "budgetCurrency", "location", "plan"],
  ["customerName", "contactChannel", "contactHandle", "privacyConsent"],
];

const STEP_COPY: Record<Locale, { steps: string[]; titles: string[]; hints: string[]; next: string; back: string; today: string }> = {
  en: {
    steps: ["Request", "Details", "Contact"],
    titles: ["What do you need in Korea?", "When, and for how many?", "Where should we reach you?"],
    hints: ["Write it the way you would tell a hotel concierge.", "Skip anything you do not know yet.", "We send the quote and updates here."],
    next: "Continue",
    back: "Back",
    today: "Today",
  },
  ko: {
    steps: ["요청", "세부 정보", "연락처"],
    titles: ["한국에서 무엇이 필요하신가요?", "언제, 몇 분이신가요?", "어디로 연락드릴까요?"],
    hints: ["호텔 컨시어지에게 말하듯 적어 주세요.", "아직 모르는 항목은 비워 두셔도 됩니다.", "견적과 진행 상황을 이곳으로 보내 드립니다."],
    next: "다음",
    back: "이전",
    today: "오늘",
  },
};

type Done = { code: string; trackingPath: string };

/**
 * The request app: three short steps and a live summary. The summary runs the
 * same classifier, planner and price list as the server, so what the customer
 * sees before sending is what the desk creates.
 */
/** Fee lines come from the server in English; the Korean form shows them in Korean. */
const KO_FEE_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.values(CATEGORY_LABEL).map((label) => [label.en, label.ko])),
  "Same-day priority handling": "당일 우선 처리",
};

/** The channel tag a visitor arrived with (`?ref=reddit`), kept for this tab by the boot script. */
function readRef(): string | undefined {
  try {
    return window.sessionStorage.getItem("kc-ref") ?? undefined;
  } catch {
    return undefined;
  }
}

const PILOT_REQUIRED = {
  en: { serviceDate: "Choose the day.", serviceTime: "Choose the time.", partySize: "Tell us how many people." },
  ko: { serviceDate: "날짜를 골라 주세요.", serviceTime: "시간을 골라 주세요.", partySize: "인원을 알려 주세요." },
};

const PILOT_NOTE = {
  en: "Free pilot: this fee is waived for now. We take restaurant requests only, and you pay the venue directly.",
  ko: "시범 운영 중이라 이 수수료는 받지 않습니다. 식당 요청만 받으며, 식당 비용은 현장에서 직접 내시면 됩니다.",
};

type Props = { locale: Locale; t: Copy; initialPlan: Plan; pilot?: boolean };

export function RequestApp(props: Props) {
  return props.locale === "ko" ? (
    <KoreanUi>
      <RequestForm {...props} />
    </KoreanUi>
  ) : (
    <RequestForm {...props} />
  );
}

/** What the customer has typed survives a switch between the English and Korean pages, in this tab only. */
const DRAFT_KEY = "kc-request-draft";

function RequestForm({ locale, t, initialPlan, pilot = false }: Props) {
  const s = STEP_COPY[locale];
  const [form, setForm] = useState<FormState>({
    message: "", language: locale === "ko" ? "ko" : "en", category: "", serviceDate: "", serviceTime: "", partySize: "", budgetAmount: "",
    budgetCurrency: locale === "ko" ? "KRW" : "USD", location: "", plan: initialPlan, customerName: "", contactChannel: pilot ? "EMAIL" : "WHATSAPP", contactHandle: "", privacyConsent: false, website: "",
  });
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? "null") as { form?: Partial<FormState>; step?: number } | null;
      if (saved?.form) {
        /* eslint-disable react-hooks/set-state-in-effect -- restoring a draft from the browser can only happen after mount */
        setForm((current) => ({ ...current, ...saved.form, ...(pilot ? { contactChannel: "EMAIL" as const } : {}), privacyConsent: false, website: "" }));
        if (typeof saved.step === "number" && saved.step >= 0 && saved.step <= 2) setStep(saved.step);
      }
    } catch {
      // A broken draft is ignored.
    }
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pilot]);

  useEffect(() => {
    if (!restored) return;
    try {
      if (done) window.sessionStorage.removeItem(DRAFT_KEY);
      else window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form, step }));
    } catch {
      // Private browsing without storage: the form still works, it just does not survive the switch.
    }
  }, [form, step, done, restored]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      const rest = Object.fromEntries(Object.entries(errors).filter(([name]) => name !== key));
      setErrors(rest);
      if (Object.keys(rest).length === 0) setBanner(null);
    }
  };
  const status = (key: keyof FormState) => (errors[key] ? { type: "error" as const, message: errors[key] } : undefined);

  const preview = useMemo(() => {
    if (form.message.trim().length < 3 && !form.category) return null;
    const classification = classifyRequest({
      message: form.message,
      serviceDate: form.serviceDate && form.serviceTime ? kstDate(form.serviceDate, form.serviceTime) : null,
      hint: form.category || null,
    });
    const tasks = planTasks({
      categories: classification.categories,
      signals: classification.signals,
      urgency: classification.urgency,
      plan: form.plan,
      contactChannel: form.contactChannel,
      source: "WEB",
      hasServiceDate: Boolean(form.serviceDate),
    });
    return {
      categories: classification.categories,
      urgency: classification.urgency,
      agents: [...new Set(tasks.map((task) => task.agent))],
      quote: buildQuote({ categories: classification.categories, plan: form.plan, urgency: classification.urgency }),
    };
  }, [form.message, form.category, form.serviceDate, form.serviceTime, form.plan, form.contactChannel]);

  const privacy = privacyCopy[locale];
  const localize = (fields: Record<string, string>) => {
    const out = locale === "en" ? { ...fields } : Object.fromEntries(Object.entries(fields).map(([key, message]) => [key, t.errors.fields[key] ?? message]));
    if (out.privacyConsent) out.privacyConsent = privacy.consentRequired;
    return out;
  };

  /** Validates the whole form and returns the errors that belong to steps up to `through`. */
  function check(through: number): Record<string, string> {
    const parsed = webRequestSchema.safeParse(form);
    // Pilot: a restaurant cannot be booked without a day, a time and a head count, so ask up front.
    const missing: Record<string, string> = {};
    if (pilot) {
      const need = locale === "ko" ? PILOT_REQUIRED.ko : PILOT_REQUIRED.en;
      if (!form.serviceDate) missing.serviceDate = need.serviceDate;
      if (!form.serviceTime) missing.serviceTime = need.serviceTime;
      if (!form.partySize) missing.partySize = need.partySize;
    }
    if (parsed.success && Object.keys(missing).length === 0) return {};
    const all = { ...missing, ...(parsed.success ? {} : localize(fieldErrors(parsed.error))) };
    const allowed = new Set(STEP_FIELDS.slice(0, through + 1).flat() as string[]);
    return Object.fromEntries(Object.entries(all).filter(([key]) => allowed.has(key)));
  }

  function goNext() {
    const found = check(step);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setBanner(t.errors.generic);
      return;
    }
    setBanner(null);
    setStep((current) => Math.min(current + 1, 2));
    window.scrollTo({ top: 0 });
  }

  async function submit() {
    const found = check(2);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setBanner(t.errors.generic);
      const firstStep = STEP_FIELDS.findIndex((fields) => fields.some((field) => field in found));
      if (firstStep >= 0) setStep(firstStep);
      return;
    }
    setBanner(null);
    try {
      const response = await fetch("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, ref: readRef() }) });
      const data = (await response.json().catch(() => null)) as { code?: string; trackingPath?: string; fieldErrors?: Record<string, string>; error?: string; pilot?: string } | null;
      if (response.status === 201 && data?.code && data.trackingPath) {
        setDone({ code: data.code, trackingPath: data.trackingPath });
      } else if (response.status === 422 && data?.fieldErrors) {
        setErrors(localize(data.fieldErrors));
        setBanner(t.errors.generic);
      } else {
        // Pilot refusals (restaurants only, daily limit) come with their own explanation in the customer's language.
        setBanner(data?.pilot && data.error ? data.error : response.status === 429 ? t.errors.rate : t.errors.network);
      }
    } catch {
      setBanner(t.errors.network);
    }
  }

  if (done) {
    return (
      <VStack gap={4} maxWidth={560} hAlign="center" paddingBlock={8} className="mx-auto text-center">
        <CircleCheck size={56} className="text-success" aria-hidden="true" />
        <Heading level={1} justify="center">{t.done.title}</Heading>
        <Text type="display-3" hasTabularNumbers>{done.code}</Text>
        <Text type="large" color="secondary" justify="center">{t.done.line}</Text>
        <HStack gap={2} wrap="wrap" hAlign="center">
          <Button label={t.done.track} variant="primary" size="lg" href={done.trackingPath} />
          <Button
            label={t.done.another}
            size="lg"
            onClick={() => {
              setDone(null);
              setStep(0);
              setForm((current) => ({ ...current, message: "", category: "", serviceDate: "", serviceTime: "", partySize: "", budgetAmount: "", location: "" }));
            }}
          />
        </HStack>
      </VStack>
    );
  }

  return (
    <VStack gap={6} maxWidth={1040} paddingBlock={4} className="mx-auto w-full">
      <Stepper activeStep={step} onStepClick={(index) => index < step && setStep(index)} label={t.title}>
        {s.steps.map((label, index) => (
          <Step key={label} step={index} label={label} />
        ))}
      </Stepper>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <VStack gap={5}>
          <VStack gap={1}>
            <Heading level={1}>{s.titles[step]}</Heading>
            <Text type="large" color="secondary">{s.hints[step]}</Text>
          </VStack>

          {banner && <Banner status="error" title={banner} />}

          {step === 0 && (
            <VStack gap={4}>
              <TextArea
                label={t.fields.message}
                value={form.message}
                onChange={(value) => set("message", value)}
                placeholder={t.fields.messagePlaceholder}
                rows={6}
                maxLength={2000}
                isRequired
                status={status("message")}
              />
              <VStack gap={1.5}>
                <Text type="label">{t.fields.language}</Text>
                <SegmentedControl label={t.fields.language} value={form.language} onChange={(value) => set("language", value as Language)} layout="fill">
                  {LANGUAGES.map((language) => (
                    <SegmentedControlItem key={language} value={language} label={LANGUAGE_LABEL[language]} />
                  ))}
                </SegmentedControl>
              </VStack>
              <Selector
                label={t.fields.category}
                value={form.category || "AUTO"}
                onChange={(value) => set("category", value && value !== "AUTO" ? (value as Category) : "")}
                options={[
                  { value: "AUTO", label: t.fields.categoryAuto },
                  ...CATEGORIES.filter((category) => category !== "GENERAL").map((category) => ({ value: category, label: CATEGORY_LABEL[category][locale] })),
                ]}
              />
            </VStack>
          )}

          {step === 1 && (
            <VStack gap={4}>
              <div className="grid gap-4 sm:grid-cols-2">
                <DateInput
                  label={t.fields.date}
                  value={(form.serviceDate || undefined) as never}
                  onChange={(value) => set("serviceDate", (value as string | undefined) ?? "")}
                  isOptional={!pilot}
                  isRequired={pilot}
                  status={status("serviceDate")}
                />
                <TimeInput
                  label={t.fields.time}
                  value={(form.serviceTime || undefined) as never}
                  onChange={(value) => set("serviceTime", ((value as string | undefined) ?? "").slice(0, 5))}
                  hourFormat="24h"
                  increment={30}
                  hasClear
                  isOptional={!pilot}
                  isRequired={pilot}
                  status={status("serviceTime")}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px]">
                <NumberInput
                  label={t.fields.party}
                  value={form.partySize ? Number(form.partySize) : null}
                  onChange={(value) => set("partySize", Number.isFinite(value) ? String(value) : "")}
                  min={1}
                  max={200}
                  isOptional={!pilot}
                  isRequired={pilot}
                  status={status("partySize")}
                />
                <NumberInput
                  label={t.fields.budget}
                  value={form.budgetAmount ? Number(form.budgetAmount) : null}
                  onChange={(value) => set("budgetAmount", Number.isFinite(value) ? String(value) : "")}
                  min={0}
                  isOptional
                  status={status("budgetAmount")}
                />
                <Selector
                  label={t.fields.currency}
                  value={form.budgetCurrency}
                  onChange={(value) => value && set("budgetCurrency", value as FormState["budgetCurrency"])}
                  options={CURRENCIES.map((currency) => ({ value: currency, label: currency }))}
                />
              </div>
              <TextInput
                label={t.fields.location}
                value={form.location}
                onChange={(value) => set("location", value)}
                placeholder={t.fields.locationPlaceholder}
                isOptional
                status={status("location")}
              />
              {!pilot && <VStack gap={1.5}>
                <Text type="label">{t.fields.plan}</Text>
                <SegmentedControl label={t.fields.plan} value={form.plan} onChange={(value) => set("plan", value as Plan)} layout="fill">
                  <SegmentedControlItem value="PAY_PER_TASK" label={t.fields.planTask} />
                  <SegmentedControlItem value="VIP_WEEKLY" label={t.fields.planWeek} />
                  <SegmentedControlItem value="VIP_MONTHLY" label={t.fields.planMonth} />
                </SegmentedControl>
              </VStack>}
            </VStack>
          )}

          {step === 2 && (
            <VStack gap={4}>
              <TextInput
                label={t.fields.name}
                value={form.customerName}
                onChange={(value) => set("customerName", value)}
                autoComplete="name"
                isRequired
                status={status("customerName")}
              />
              <VStack gap={1.5}>
                {!pilot && <Text type="label">{t.fields.channel}</Text>}
                {!pilot && <SegmentedControl label={t.fields.channel} value={form.contactChannel} onChange={(value) => set("contactChannel", value as ContactChannel)} layout="fill">
                  {CONTACT_CHANNELS.map((channel) => (
                    <SegmentedControlItem key={channel} value={channel} label={CONTACT_LABEL[channel]} />
                  ))}
                </SegmentedControl>}
              </VStack>
              <TextInput
                label={t.fields.handle[form.contactChannel]}
                type={form.contactChannel === "EMAIL" ? "email" : form.contactChannel === "WHATSAPP" ? "tel" : "text"}
                value={form.contactHandle}
                onChange={(value) => set("contactHandle", value)}
                placeholder={t.fields.handlePlaceholder[form.contactChannel]}
                autoComplete={form.contactChannel === "EMAIL" ? "email" : form.contactChannel === "WHATSAPP" ? "tel" : "off"}
                isRequired
                status={status("contactHandle")}
              />
              <VStack gap={1}>
                <CheckboxInput
                  label={privacy.consentLabel}
                  description={privacy.consentHint}
                  value={form.privacyConsent}
                  onChange={(checked) => set("privacyConsent", checked)}
                  isRequired
                  status={status("privacyConsent")}
                />
                <Link href={privacy.href} target="_blank">{privacy.consentLink}</Link>
              </VStack>
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="sr-only"
                value={form.website}
                onChange={(event) => set("website", event.target.value)}
              />
            </VStack>
          )}

          <HStack gap={2} hAlign="between" paddingBlockStart={2}>
            {step > 0 ? (
              <Button label={s.back} variant="ghost" size="lg" icon={<ArrowLeft size={18} />} onClick={() => setStep(step - 1)} />
            ) : (
              <span />
            )}
            {step < 2 ? (
              <Button label={s.next} variant="primary" size="lg" endContent={<ArrowRight size={18} />} onClick={goNext} />
            ) : (
              <Button label={t.submit} variant="primary" size="lg" clickAction={submit} />
            )}
          </HStack>
        </VStack>

        <Card padding={5} className="lg:sticky lg:top-24">
          <VStack gap={4}>
            <Heading level={2}>{t.slip.title}</Heading>
            {preview ? (
              <>
                <MetadataList>
                  <MetadataListItem label={t.slip.service}>
                    {preview.categories.map((category) => CATEGORY_LABEL[category][locale]).join(", ")}
                  </MetadataListItem>
                  <MetadataListItem label={t.slip.agents}>
                    {preview.agents.map((agent) => (locale === "ko" ? AGENT_META[agent].nameKo : AGENT_META[agent].name)).join(", ")}
                  </MetadataListItem>
                  <MetadataListItem label={t.slip.priority}>
                    {preview.urgency === "URGENT" ? <Badge variant="warning" label={t.slip.urgent} /> : t.slip.normal}
                  </MetadataListItem>
                </MetadataList>
                <Divider />
                <VStack gap={1.5}>
                  {preview.quote.lineItems.map((item) => (
                    <HStack key={item.label} hAlign="between" gap={3}>
                      <Text color="secondary">{locale === "ko" ? (KO_FEE_LABEL[item.label] ?? item.label) : item.label}</Text>
                      <Text hasTabularNumbers>{formatMoney(item.amountCents)}</Text>
                    </HStack>
                  ))}
                </VStack>
                <HStack hAlign="between" vAlign="end" gap={3}>
                  <Text type="label">{t.slip.fee}</Text>
                  <Text type="display-3" hasTabularNumbers>{formatMoney(preview.quote.totalCents)}</Text>
                </HStack>
                <Text type="supporting" color="secondary">{pilot ? PILOT_NOTE[locale === "ko" ? "ko" : "en"] : t.slip.note}</Text>
              </>
            ) : (
              <Text color="secondary">{t.slip.empty}</Text>
            )}
          </VStack>
        </Card>
      </div>
    </VStack>
  );
}
