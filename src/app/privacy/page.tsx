import type { Metadata } from "next";
import { PrivacyScreen } from "@/components/app/PrivacyScreen";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return <PrivacyScreen locale="en" />;
}
