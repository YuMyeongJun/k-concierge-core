/** Korean wording for the control tower. Ticket titles stay English in the database because agent prompts use them. */
const TITLES: Record<string, string> = {
  "Call the restaurant and secure the table": "식당에 전화해 테이블 확보",
  "Call the clinic or salon and book the appointment": "병원·미용실에 전화해 예약",
  "Call to confirm the interpreter and meeting logistics": "통역사와 미팅 준비 사항 전화 확인",
  "Place the order and arrange delivery": "주문과 배송 처리",
  "Urgent call on the customer's behalf": "고객 대신 긴급 전화",
  "Analyze the request, draft the itinerary, confirm the quote": "요청 분석, 일정표 초안, 견적 확정",
  "Reply in the customer's DM thread with the tracking link": "고객 DM에 추적 링크로 답장",
  "Source partner options": "제휴 옵션 소싱",
  "Book the transport on the Korean booking site": "국내 예매 사이트에서 교통편 예약",
  "Final QA and customer briefing": "최종 검수와 고객 브리핑",
  "Reminders and change tracking for the stay": "체류 기간 리마인드와 변경 추적",
};

const TRACKS: Record<string, string> = { dining: "식당", medical_beauty: "병원·뷰티", business: "비즈니스", shopping: "쇼핑", emergency: "긴급", transport: "교통", stay: "숙소", general: "일반" };

export function taskTitleKo(title: string): string {
  if (TITLES[title]) return TITLES[title];
  const research = title.match(/^Parallel research: (.+)$/);
  if (research) return `병렬 리서치: ${research[1].split(", ").map((track) => TRACKS[track] ?? track).join(", ")}`;
  return title;
}

export const STAGE_NAME_KO: Record<number, string> = { 1: "기획과 리서치 (무료 구간)", 2: "실행 (고객 진행 요청 후)", 3: "검수와 브리핑", 4: "체류 모니터링" };
export const ACTOR_KO: Record<string, string> = { CUSTOMER: "고객", OPERATOR: "운영자", SYSTEM: "시스템", ASSISTANT: "AI 비서", DUET: "듀엣", PICKLE: "운영자 실행", MUSE: "뮤즈", DOTS: "닷", GROK: "스카우트" };
export const SOURCE_KO: Record<string, string> = { WEB: "웹", INSTAGRAM_DM: "Instagram DM", THREADS_DM: "Threads DM", ADMIN: "운영자 등록" };
export const PAYMENT_STATUS_KO: Record<string, string> = { PENDING: "결제 대기", PAID: "결제 완료", EXPIRED: "만료", FAILED: "실패", VOID: "무효" };

/** Fallback options are stored in English for the agents; the operator reads them in Korean. */
export const FALLBACK_KO: Record<string, string> = {
  "Same day, up to 60 minutes earlier or later": "같은 날 앞뒤 60분 이내",
  "Counter or hall seating if no private room": "룸이 없으면 홀이나 카운터석",
  "Same day, any time slot": "같은 날 다른 시간",
  "The following day": "다음 날",
  "Second-choice interpreter from the shortlist": "후보 중 2순위 통역사",
  "Second-cheapest seller if the first is out of stock": "품절이면 두 번째로 싼 판매처",
  "Next departure on the same day": "같은 날 다음 출발편",
};
