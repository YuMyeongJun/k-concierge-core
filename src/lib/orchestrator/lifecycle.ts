import "server-only";
import { db } from "@/lib/db";
import { REQUEST_STATUS_LABEL, type RequestStatus, type TaskStatus } from "@/lib/domain";
import { trackingUrl } from "@/lib/env";
import { buildBriefingDraft } from "./briefing";
import { deriveRequestStatus } from "./state-machine";

/** Appends a line to a request's audit trail. */
export async function logEvent(event: {
  requestId: string;
  taskId?: string | null;
  type: string;
  actor: string;
  message: string;
}): Promise<void> {
  await db.requestEvent.create({ data: { ...event, taskId: event.taskId ?? null } });
}

/**
 * Re-derives a request's status from its tickets and applies any forward move.
 * When a request reaches REVIEW, a briefing draft is prepared for the operator.
 */
export async function syncRequestStatus(requestId: string): Promise<RequestStatus | null> {
  let applied: RequestStatus | null = null;

  // PLANNED/QUOTED reach REVIEW through IN_PROGRESS, so allow a second hop.
  for (let hop = 0; hop < 3; hop += 1) {
    const request = await db.request.findUnique({
      where: { id: requestId },
      include: { tasks: true },
    });
    if (!request) return applied;

    const current = request.status as RequestStatus;
    const next = deriveRequestStatus(
      current,
      request.tasks.map((task) => ({ stage: task.stage, status: task.status as TaskStatus })),
    );
    if (!next || next === current) break;

    // Guard on the status we read, so two concurrent webhooks cannot both apply the move.
    const updated = await db.request.updateMany({
      where: { id: requestId, status: current },
      data: {
        status: next,
        ...(next === "REVIEW" && request.briefingStatus === "NONE"
          ? {
              briefingDraft: buildBriefingDraft(request, request.tasks, trackingUrl(request.publicToken)),
              briefingStatus: "DRAFT",
            }
          : {}),
      },
    });
    if (updated.count === 0) break;

    applied = next;
    await logEvent({
      requestId,
      type: "STATUS_CHANGED",
      actor: "SYSTEM",
      message: `상태 변경: ${REQUEST_STATUS_LABEL[next].ko}${next === "REVIEW" ? ", 브리핑 초안 준비됨" : ""}.`,
    });
  }

  return applied;
}
