import type { Metadata } from "next";
import { RequestScreen } from "@/components/app/RequestScreen";

export const metadata: Metadata = { title: "Start a request" };

export default function RequestPage(props: PageProps<"/request">) {
  return <RequestScreen locale="en" searchParams={props.searchParams} />;
}
