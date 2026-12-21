/**
 * The operator's wizard: for one request, which step it is on and the single
 * thing to do next. Pure, so the rules can be tested without a database.
 */

export const GUIDE_STEPS = ["리서치·견적", "무료 플랜 발송", "고객 진행 요청", "전화·예약 실행", "검수·브리핑", "완료"] as const;

export type GuideTask = { id: string; agent: string; stage: number; status: string; requiresApproval: boolean; title: string };
export type GuideInput = {
  status: string;
  paid: boolean;
  planSent: boolean;
  hasPlanDraft: boolean;
  briefingSent: boolean;
  unsentMessages: number;
  autopilot: boolean;
  autoSend: boolean;
  tasks: GuideTask[];
};

export type Guide = {
  step: number;
  /** "do": the operator acts. "wait": someone else's turn. "done": nothing left. */
  kind: "do" | "wait" | "done";
  title: string;
  detail: string;
  /** In-page anchor of the section where the action is. */
  anchor: string | null;
  action: string | null;
};

const open = (task: GuideTask) => task.status !== "DONE" && task.status !== "CANCELLED";

export function operatorGuide(input: GuideInput): Guide {
  const { tasks } = input;
  if (input.status === "CANCELLED") return { step: 5, kind: "done", title: "취소된 요청입니다", detail: "더 할 일이 없습니다.", anchor: null, action: null };

  // A message waiting to be sent by hand blocks the customer whatever the step, so it comes first.
  const sendFirst = (guide: Guide): Guide =>
    input.unsentMessages > 0
      ? { step: guide.step, kind: "do", title: `고객에게 보낼 메시지가 ${input.unsentMessages}건 있습니다`, detail: "메시지를 복사하거나 메일·WhatsApp을 열어 보낸 뒤 발송 완료로 표시하세요. 고객은 이 메시지를 받아야 다음으로 넘어갑니다.", anchor: "section-messages", action: "메시지 보내기" }
      : guide;

  const stuck = tasks.find((task) => task.status === "NEEDS_INPUT" || task.status === "FAILED");
  const stuckGuide = (step: number, task: GuideTask): Guide => ({
    step,
    kind: "do",
    title: task.status === "FAILED" ? "실패한 작업이 있습니다" : "확인이 필요한 작업이 있습니다",
    detail: task.status === "FAILED" ? "티켓의 사유를 확인하고 다시 시도하세요." : "티켓에 적힌 질문을 확인하고, 확인한 내용을 적어 다시 실행하세요.",
    anchor: `task-${task.id}`,
    action: "해당 티켓으로",
  });

  // 1. Research and quote
  const stageOne = tasks.filter((task) => task.stage === 1 && task.status !== "CANCELLED");
  const stageOneOpen = stageOne.filter(open);
  if (stageOneOpen.length > 0 && !input.planSent && !input.paid) {
    const blocked = stageOneOpen.find((task) => task.status === "NEEDS_INPUT" || task.status === "FAILED");
    if (blocked) return stuckGuide(0, blocked);
    return input.autopilot
      ? { step: 0, kind: "wait", title: "AI가 리서치와 견적을 진행 중입니다", detail: "보통 2~3분 걸립니다. 이 화면은 자동으로 새로고침됩니다. 멈춘 것 같으면 지금 실행을 누르세요.", anchor: "section-tickets", action: null }
      : { step: 0, kind: "do", title: "리서치와 견적 티켓을 처리하세요", detail: `열린 티켓 ${stageOneOpen.length}개의 프롬프트를 AI 앱에 붙여넣고, 답변을 티켓에 기록합니다.`, anchor: `task-${stageOneOpen[0].id}`, action: "첫 티켓으로" };
  }

  // 2. Free plan
  if (!input.planSent && !input.paid) {
    if (input.autopilot && input.autoSend && !input.hasPlanDraft) return { step: 1, kind: "wait", title: "AI가 무료 플랜을 작성 중입니다", detail: "작성이 끝나면 견적과 함께 자동으로 발송됩니다.", anchor: "section-plan", action: null };
    return { step: 1, kind: "do", title: input.hasPlanDraft ? "무료 플랜을 확인하고 발송하세요" : "무료 플랜을 만들어 발송하세요", detail: input.hasPlanDraft ? "작성된 플랜을 읽어 보고, 고칠 곳이 없으면 견적과 함께 발송합니다." : "리서치 결과로 만들기를 누른 뒤 문장을 다듬어 발송합니다.", anchor: "section-plan", action: "무료 플랜으로" };
  }

  // 3. Payment
  if (!input.paid) return sendFirst({ step: 2, kind: "wait", title: "고객의 진행 요청을 기다리는 중입니다", detail: "고객이 자기 페이지에서 플랜을 보고 진행을 요청하면(유료 운영 시 결제하면) 다음 단계가 열립니다. 지금 할 일은 없습니다.", anchor: null, action: null });

  // 4. Execution
  const exec = tasks.filter((task) => task.stage === 2 && open(task));
  if (exec.length > 0) {
    const waiting = exec.find((task) => task.status === "NEEDS_APPROVAL");
    if (waiting) return sendFirst({ step: 3, kind: "do", title: "전화·예약을 시작하세요", detail: `${exec.length}건이 남았습니다. 대상과 통화 스크립트를 확인하고 승인하고 실행 시작을 누릅니다.`, anchor: `task-${waiting.id}`, action: "실행 티켓으로" });
    const blocked = exec.find((task) => task.status === "NEEDS_INPUT" || task.status === "FAILED");
    if (blocked) return stuckGuide(3, blocked);
    return sendFirst({ step: 3, kind: "do", title: "전화·예약 결과를 기록하세요", detail: "실행 안내대로 진행한 뒤, 결과를 고객의 언어로 한두 문장 적어 기록합니다.", anchor: `task-${exec[0].id}`, action: "실행 티켓으로" });
  }

  // 5. QA and briefing
  if (!input.briefingSent) {
    const later = tasks.filter((task) => task.stage >= 3 && open(task));
    const qa = later.find((task) => task.stage === 3);
    if (qa && (qa.status === "NEEDS_INPUT" || qa.status === "FAILED")) return stuckGuide(4, qa);
    if (qa && input.autopilot) return sendFirst({ step: 4, kind: "wait", title: "AI가 최종 검수를 진행 중입니다", detail: "검수가 끝나면 브리핑 초안이 준비됩니다.", anchor: "section-briefing", action: null });
    if (qa) return sendFirst({ step: 4, kind: "do", title: "최종 검수 티켓을 처리하세요", detail: "듀엣 프롬프트를 복사해 답변을 기록하면 브리핑 초안이 만들어집니다.", anchor: `task-${qa.id}`, action: "검수 티켓으로" });
    return sendFirst({ step: 4, kind: "do", title: "최종 브리핑을 확인하고 발송하세요", detail: "예약 내용이 실제와 맞는지 확인한 뒤 발송합니다.", anchor: "section-briefing", action: "브리핑으로" });
  }

  // 6. Done
  if (stuck) return stuckGuide(5, stuck);
  const rest = tasks.filter(open);
  if (rest.length > 0 && !input.autopilot) return sendFirst({ step: 5, kind: "do", title: "남은 티켓을 처리하세요", detail: "체류 기간 리마인드 일정을 받아 기록합니다.", anchor: `task-${rest[0].id}`, action: "티켓으로" });
  return sendFirst({ step: 5, kind: "done", title: "브리핑까지 끝났습니다", detail: "고객의 일정이 모두 끝나면 종료 단계로 변경하세요.", anchor: null, action: null });
}
