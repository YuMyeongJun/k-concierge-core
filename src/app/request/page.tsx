import type { Metadata } from "next";
import { SEO, pageMeta } from "@/lib/seo";
import { RequestScreen } from "@/components/app/RequestScreen";

export const metadata: Metadata = pageMeta({ locale: "en", path: "/request", title: SEO.en.requestTitle, description: SEO.en.requestDescription });

export default function RequestPage(props: PageProps<"/request">) {
  return <RequestScreen locale="en" searchParams={props.searchParams} />;
}
