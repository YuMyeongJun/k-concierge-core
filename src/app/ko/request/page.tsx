import type { Metadata } from "next";
import { SEO, pageMeta } from "@/lib/seo";
import { RequestScreen } from "@/components/app/RequestScreen";

export const metadata: Metadata = pageMeta({ locale: "ko", path: "/request", title: SEO.ko.requestTitle, description: SEO.ko.requestDescription });

export default function KoreanRequestPage(props: PageProps<"/ko/request">) {
  return <RequestScreen locale="ko" searchParams={props.searchParams} />;
}
