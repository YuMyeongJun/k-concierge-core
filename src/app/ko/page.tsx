import type { Metadata } from "next";
import { Landing } from "@/components/marketing/Landing";

export const metadata: Metadata = {
  title: "K-Concierge AI: 나만의 한국 AI 데스크",
  description:
    "한국을 찾는 외국인을 위한 컨시어지 데스크. 한국어 전화 예약, 병원·뷰티 예약, 비즈니스 통역, 쇼핑 대행, 긴급 로컬 지원.",
};

export default function KoreanHomePage() {
  return <Landing locale="ko" />;
}
