import type { Metadata } from "next";

/**
 * Search and sharing text. It describes what the desk does today: finding a
 * restaurant and making the Korean phone call for visitors who cannot.
 */
export const SEO = {
  en: {
    title: "K-Concierge AI: restaurant reservations in Korea, made for you in Korean",
    description:
      "Visiting Korea? Tell us what you want to eat. We compare restaurants and make the Korean phone call to reserve your table. Free during our pilot.",
    requestTitle: "Request a restaurant reservation in Korea",
    requestDescription: "Tell us the day, the time and how many people. We send a free plan with restaurants that fit, then book the one you choose.",
  },
  ko: {
    title: "K-Concierge AI: 한국 식당 예약 대행, 외국인을 위한 AI 컨시어지",
    description:
      "한국을 찾는 외국인을 위한 식당 예약 대행. 조건을 알려 주시면 식당을 비교하고 한국어 전화 예약까지 대신합니다. 시범 운영 기간 무료.",
    requestTitle: "식당 예약 요청하기",
    requestDescription: "날짜, 시간, 인원을 알려 주세요. 조건에 맞는 식당을 무료 플랜으로 보내 드리고, 고르신 곳을 예약합니다.",
  },
};

/** Canonical address plus the English/Korean pair, so search engines show the right language. */
export function pageMeta(input: { locale: "en" | "ko"; path: "" | "/request" | "/privacy"; title: string; description?: string }): Metadata {
  const en = input.path || "/";
  const ko = `/ko${input.path}`;
  const own = input.locale === "ko" ? ko : en;
  return {
    title: input.path === "" ? { absolute: input.title } : input.title,
    ...(input.description ? { description: input.description } : {}),
    alternates: { canonical: own, languages: { en, ko, "x-default": en } },
    openGraph: {
      title: input.title,
      ...(input.description ? { description: input.description } : {}),
      url: own,
      siteName: "K-Concierge AI",
      locale: input.locale === "ko" ? "ko_KR" : "en_US",
      type: "website",
    },
  };
}
