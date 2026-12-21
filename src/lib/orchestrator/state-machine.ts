import type { RequestStatus, TaskStatus } from "@/lib/domain";

/**
 * The two state machines that drive the desk. Every status write in the app
 * goes through `canMoveRequest` / `canMoveTask`, so an out-of-order webhook or
 * a double click cannot put a record into a state the dashboard cannot explain.
 */

const REQUEST_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  PLANNED: ["QUOTED", "PAID", "IN_PROGRESS", "CANCELLED"],
  QUOTED: ["PAID", "IN_PROGRESS", "CANCELLED"],
  PAID: ["IN_PROGRESS", "REVIEW", "CANCELLED"],
  IN_PROGRESS: ["REVIEW", "CANCELLED"],
  REVIEW: ["DELIVERED", "IN_PROGRESS", "CANCELLED"],
  DELIVERED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
  CANCELLED: [],
};

const TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  QUEUED: ["DISPATCHED", "IN_PROGRESS", "NEEDS_INPUT", "DONE", "FAILED", "CANCELLED"],
  // The only way out of NEEDS_APPROVAL is the operator's explicit approval (or cancelling).
  NEEDS_APPROVAL: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["IN_PROGRESS", "NEEDS_INPUT", "DONE", "FAILED", "CANCELLED"],
  IN_PROGRESS: ["NEEDS_INPUT", "DONE", "FAILED", "CANCELLED"],
  NEEDS_INPUT: ["DISPATCHED", "IN_PROGRESS", "DONE", "FAILED", "CANCELLED"],
  FAILED: ["QUEUED", "NEEDS_APPROVAL", "CANCELLED"],
  DONE: [],
  CANCELLED: [],
};

export function canMoveRequest(from: RequestStatus, to: RequestStatus): boolean {
  return REQUEST_TRANSITIONS[from].includes(to);
}

export function nextRequestStatuses(from: RequestStatus): RequestStatus[] {
  return REQUEST_TRANSITIONS[from];
}

export function canMoveTask(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export function isTaskOpen(status: TaskStatus): boolean {
  return status !== "DONE" && status !== "CANCELLED";
}

type TaskSnapshot = { stage: number; status: TaskStatus };

/**
 * Where a request should sit given the state of its tickets. Only ever moves a
 * request forward; returns null when the current status should stand.
 *
 * Stage 1 is planning and research, stage 2 is execution. Stage 3 (final QA)
 * and stage 4 (stay monitoring) run after the core work and do not hold a
 * request back from review.
 */
export function deriveRequestStatus(current: RequestStatus, tasks: TaskSnapshot[]): RequestStatus | null {
  if (current === "CLOSED" || current === "CANCELLED" || current === "DELIVERED" || current === "REVIEW") {
    return null;
  }

  const core = tasks.filter((task) => task.stage <= 2 && task.status !== "CANCELLED");
  const coreFinished = core.length > 0 && core.every((task) => task.status === "DONE");
  if (coreFinished) {
    // PLANNED and QUOTED cannot jump straight to REVIEW; they pass through IN_PROGRESS first.
    return canMoveRequest(current, "REVIEW") ? "REVIEW" : "IN_PROGRESS";
  }

  const executionStarted = tasks.some(
    (task) => task.stage >= 2 && ["DISPATCHED", "IN_PROGRESS", "NEEDS_INPUT", "DONE"].includes(task.status),
  );
  if (executionStarted && current !== "IN_PROGRESS" && canMoveRequest(current, "IN_PROGRESS")) {
    return "IN_PROGRESS";
  }

  return null;
}
