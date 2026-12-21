import { formatMoney, type QuoteLineItem } from "@/lib/domain";

/**
 * Every fixed message the desk sends a customer, in English or Korean.
 * The plan and the briefing themselves are written per request; these are the
 * envelopes around them.
 */

type Message = { subject: string; body: string };
type Base = { language: string; name: string; code: string; url: string; pilot: boolean };

const ko = (language: string) => language === "ko";
const first = (name: string) => name.trim().split(/\s+/)[0];
const SIGN = { en: "K-Concierge AI desk", ko: "K-Concierge AI 데스크" };

export function receivedMessage(input: Base & { services: string; feeCents: number }): Message {
  const fee = formatMoney(input.feeCents);
  if (ko(input.language)) {
    return {
      subject: `요청을 접수했습니다 · ${input.code}`,
      body: [
        `${input.name.trim()}님, 안녕하세요.`,
        "",
        `K-Concierge 요청 ${input.code}을(를) 접수했습니다 (${input.services}).`,
        "지금 선택지를 조사하고 있으며, 무료 플랜을 보내 드리겠습니다. 플랜에는 비용이 들지 않습니다.",
        input.pilot ? `시범 운영 기간이라 실행(전화·예약)도 무료입니다. 정식 수수료는 약 ${fee}입니다.` : `플랜을 보신 뒤 실행을 맡기시면 데스크 수수료는 약 ${fee}입니다. 식당·업체에 내는 비용은 실비이며 포함되지 않습니다.`,
        "",
        `진행 상황: ${input.url}`,
        "",
        SIGN.ko,
      ].join("\n"),
    };
  }
  return {
    subject: `We have your request · ${input.code}`,
    body: [
      `Hello ${first(input.name)},`,
      "",
      `Thank you. Your K-Concierge request ${input.code} is with our desk (${input.services}).`,
      "We are researching your options now and will send you a free plan. There is nothing to pay for it.",
      input.pilot
        ? `We are running a free pilot, so having us act on it (the call or the booking) costs nothing either. The normal desk fee would be about ${fee}.`
        : `If you then want us to act on it, the desk fee is about ${fee}. Venue, provider, and product costs are billed at cost and are not included.`,
      "",
      `Follow progress here: ${input.url}`,
      "",
      SIGN.en,
    ].join("\n"),
  };
}

export function planMessage(input: Base & { lineItems: QuoteLineItem[]; totalCents: number; currency: string }): Message {
  const lines = input.lineItems.map((item) => `- ${item.label}: ${formatMoney(item.amountCents, input.currency)}`).join("\n");
  const total = formatMoney(input.totalCents, input.currency);
  if (ko(input.language)) {
    return {
      subject: `무료 플랜이 준비됐습니다 · ${input.code}`,
      body: [
        `${input.name.trim()}님, 안녕하세요.`,
        "",
        `요청 ${input.code}의 무료 플랜이 준비됐습니다. 아래 링크에서 저희가 찾은 선택지를 확인하세요.`,
        "",
        ...(input.pilot
          ? [`시범 운영 기간이라 전화·예약 실행도 무료입니다 (정식 수수료 ${total}). 링크에서 "진행해 주세요"를 누르시면 바로 시작합니다.`]
          : ["지금까지는 비용이 없습니다. 전화나 예약을 저희에게 맡기시면 데스크 수수료는 다음과 같습니다.", lines, `수수료 합계: ${total}`, "", "식당·업체에 내는 비용은 실비이며 포함되지 않습니다."]),
        "",
        `플랜 보기: ${input.url}`,
        "",
        SIGN.ko,
      ].join("\n"),
    };
  }
  return {
    subject: `Your free plan · ${input.code}`,
    body: [
      `Hello ${first(input.name)},`,
      "",
      `Your free plan for request ${input.code} is ready. Open the link below to see the options we found.`,
      "",
      ...(input.pilot
        ? [`We are running a free pilot, so the call or the booking costs you nothing (the normal desk fee is ${total}). Press "Go ahead" on the page and we will start.`]
        : [
            "There is nothing to pay so far. If you would like us to make the call or the booking for you, the desk fee is:",
            lines,
            `Total service fee: ${total}`,
            "",
            "Venue, provider, and product costs are billed at cost and are not included.",
          ]),
      "",
      input.pilot ? `See your plan: ${input.url}` : `See your plan, and pay only if you want us to go ahead: ${input.url}`,
      "",
      SIGN.en,
    ].join("\n"),
  };
}

export function goAheadMessage(input: Base & { amount: string }): Message {
  if (ko(input.language)) {
    return {
      subject: input.pilot ? `진행을 시작합니다 · ${input.code}` : `결제를 확인했습니다 · ${input.code}`,
      body: [
        `${input.name.trim()}님, 안녕하세요.`,
        "",
        input.pilot ? `요청 ${input.code}을(를) 진행합니다. 시범 운영 기간이라 수수료는 없습니다.` : `요청 ${input.code}의 결제 ${input.amount}을(를) 확인했습니다. 지금 진행을 시작합니다.`,
        "",
        `진행 상황: ${input.url}`,
        "",
        SIGN.ko,
      ].join("\n"),
    };
  }
  return {
    subject: input.pilot ? `We are starting · ${input.code}` : `Payment received · ${input.code}`,
    body: [
      `Hello ${first(input.name)},`,
      "",
      input.pilot
        ? `Our desk is starting on request ${input.code} now. There is no charge during the pilot.`
        : `We received your payment of ${input.amount} for request ${input.code}. Our desk is starting on it now.`,
      "",
      `Follow progress: ${input.url}`,
      "",
      SIGN.en,
    ].join("\n"),
  };
}

export function stepDoneMessage(input: Base & { summary: string | null }): Message {
  if (ko(input.language)) {
    return {
      subject: `진행 상황 안내 · ${input.code}`,
      body: [`${input.name.trim()}님, 안녕하세요.`, "", `요청 ${input.code}의 한 단계가 끝났습니다.`, ...(input.summary ? ["", input.summary] : []), "", "세부 내용을 확인한 뒤 곧 최종 안내를 보내 드리겠습니다.", "", `진행 상황: ${input.url}`, "", SIGN.ko].join("\n"),
    };
  }
  return {
    subject: `Update on your request · ${input.code}`,
    body: [
      `Hello ${first(input.name)},`,
      "",
      `Good news: a step of your request ${input.code} is done.`,
      ...(input.summary ? ["", input.summary] : []),
      "",
      "We are checking the details and will send your full briefing shortly.",
      "",
      `Follow progress: ${input.url}`,
      "",
      SIGN.en,
    ].join("\n"),
  };
}

export function briefingSubject(language: string, code: string): string {
  return ko(language) ? `최종 안내 · ${code}` : `Your K-Concierge briefing · ${code}`;
}
