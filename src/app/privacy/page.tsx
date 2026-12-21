import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { PrivacyScreen } from "@/components/app/PrivacyScreen";

export const metadata: Metadata = pageMeta({ locale: "en", path: "/privacy", title: "Privacy notice" });

export default function PrivacyPage() {
  return <PrivacyScreen locale="en" />;
}
