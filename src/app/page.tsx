import type { Metadata } from "next";
import { Landing } from "@/components/marketing/Landing";
import { SEO, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ locale: "en", path: "", title: SEO.en.title, description: SEO.en.description });

export default function HomePage() {
  return <Landing locale="en" />;
}
