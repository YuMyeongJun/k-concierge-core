import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { PrivacyScreen } from "@/components/app/PrivacyScreen";

export const metadata: Metadata = pageMeta({ locale: "ko", path: "/privacy", title: "개인정보 처리 안내" });

export default function KoreanPrivacyPage() {
  return <PrivacyScreen locale="ko" />;
}
