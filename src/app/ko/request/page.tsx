import type { Metadata } from "next";
import { RequestScreen } from "@/components/app/RequestScreen";

export const metadata: Metadata = { title: "요청 시작하기" };

export default function KoreanRequestPage(props: PageProps<"/ko/request">) {
  return <RequestScreen locale="ko" searchParams={props.searchParams} />;
}
