import type { Metadata } from "next";
import { Landing } from "@/components/marketing/Landing";
import { SEO, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ locale: "ko", path: "", title: SEO.ko.title, description: SEO.ko.description });

export default function KoreanHomePage() {
  return <Landing locale="ko" />;
}
