import { formatKst, parseJson } from "@/lib/domain";

/**
 * Drafts the briefing the customer receives when the work is done, in English or Korean.
 *
 * If Duet's `final_qa_briefing` ticket returned a message, that text wins.
 * Otherwise this template assembles one from the agents' reported summaries, so
 * the operator always has a draft to edit and never a blank box.
 */

type BriefingRequest = {
  code: string;
  customerName: string;
  serviceDate: Date | null;
  serviceHasTime: boolean;
  language?: string | null;
};

type BriefingTask = {
  agent: string;
  type: string;
  stage: number;
  status: string;
  title: string;
  result: string | null;
  resultSummary: string | null;
};

export function duetBriefing(tasks: BriefingTask[]): string | null {
  const final = tasks.find((task) => task.agent === "DUET" && task.type === "final_qa_briefing" && task.status === "DONE");
  const message = parseJson<{ briefing?: { message?: unknown } } | null>(final?.result, null)?.briefing?.message;
  return typeof message === "string" && message.trim() ? message.trim() : null;
}

export function buildBriefingDraft(request: BriefingRequest, tasks: BriefingTask[], trackingUrl: string): string {
  const fromDuet = duetBriefing(tasks);
  if (fromDuet) return fromDuet;

  const ko = request.language === "ko";
  const firstName = request.customerName.trim().split(/\s+/)[0] || "there";
  const done = tasks.filter((task) => task.status === "DONE" && task.resultSummary);
  const executed = done.filter((task) => task.stage === 2);
  const research = done.filter((task) => task.stage === 1 && task.agent !== "DUET");
  const open = tasks.filter((task) => task.stage <= 2 && !["DONE", "CANCELLED"].includes(task.status));

  if (ko) {
    // Research summaries are written in English for the operator, so the Korean
    // draft leaves them out whenever there is a recorded outcome to report.
    const lines: string[] = [`${request.customerName.trim() || "고객"} 님, 안녕하세요.`, "", `요청 ${request.code}의 진행 결과를 알려 드립니다.`];
    if (request.serviceDate) lines.push("", `일시: ${formatKst(request.serviceDate, request.serviceHasTime, "ko")}`);
    if (executed.length > 0) {
      lines.push("", "진행한 내용:");
      for (const task of executed) lines.push(`- ${task.resultSummary}`);
    } else if (research.length > 0) {
      lines.push("", "찾은 내용:");
      for (const task of research) lines.push(`- ${task.resultSummary}`);
    }
    if (open.length > 0) lines.push("", "아직 진행 중인 일이 있습니다. 끝나는 대로 다시 알려 드리겠습니다.");
    lines.push("", "바꿀 것이 있으면 이 메일에 답장하거나 요청 페이지에서 알려 주세요.", "", `요청 페이지: ${trackingUrl}`, "", "K-Concierge 데스크");
    return lines.join("\n");
  }

  const lines: string[] = [`Hello ${firstName},`, "", `Here is the outcome of your K-Concierge request ${request.code}.`];

  if (request.serviceDate) {
    lines.push("", `Date: ${formatKst(request.serviceDate, request.serviceHasTime)}`);
  }

  if (executed.length > 0) {
    lines.push("", "What we arranged:");
    for (const task of executed) lines.push(`- ${task.resultSummary}`);
  }
  if (research.length > 0) {
    lines.push("", executed.length > 0 ? "Background we checked for you:" : "What we found:");
    for (const task of research) lines.push(`- ${task.resultSummary}`);
  }
  if (open.length > 0) {
    lines.push("", "Still in progress:");
    for (const task of open) lines.push(`- ${task.title}`);
  }

  lines.push(
    "",
    "If anything needs to change, reply to this message and we will take care of it.",
    "",
    `Your request page: ${trackingUrl}`,
    "",
    "K-Concierge AI desk",
  );
  return lines.join("\n");
}

/**
 * Drafts the free plan: what the research found and what the desk would do next.
 * The customer reads it before paying anything, so it only uses finished stage 1 work.
 */
export function buildPlanDraft(request: BriefingRequest, tasks: BriefingTask[]): string {
  const firstName = request.customerName.trim().split(/\s+/)[0] || "there";
  const found = tasks.filter((task) => task.stage === 1 && task.status === "DONE" && task.resultSummary);
  const next = tasks.filter((task) => task.stage === 2 && task.status !== "CANCELLED");

  const lines: string[] = [`Hello ${firstName},`, "", `Here is your free plan for request ${request.code}.`];
  if (request.serviceDate) lines.push("", `Date: ${formatKst(request.serviceDate, request.serviceHasTime)}`);

  if (found.length > 0) {
    lines.push("", "What we found:");
    for (const task of found) lines.push(`- ${task.resultSummary}`);
  } else {
    lines.push("", "We have read your request and mapped out how to handle it.");
  }
  if (next.length > 0) {
    lines.push("", "If you would like us to go ahead, we will:");
    for (const task of next) lines.push(`- ${task.title}`);
  }
  lines.push("", "This plan is free and yours to keep. You only pay the desk fee if you ask us to act on it.", "", "K-Concierge AI desk");
  return lines.join("\n");
}
