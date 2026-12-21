import "server-only";

/** Server-side configuration, read at call time so tests and scripts can set values first. */

export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  // Vercel sets this for every deployment, without a scheme.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export function stripeSecretKey(): string | null {
  return process.env.STRIPE_SECRET_KEY?.trim() || null;
}

export function stripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

/** Mock payments are available only while Stripe is not configured. */
export function paymentMode(): "stripe" | "mock" {
  return stripeSecretKey() ? "stripe" : "mock";
}

export function agentWebhookSecret(): string | null {
  return process.env.AGENT_WEBHOOK_SECRET?.trim() || null;
}

export function adminPassword(): string | null {
  return process.env.ADMIN_PASSWORD?.trim() || null;
}

export function authSecret(): string | null {
  return process.env.AUTH_SECRET?.trim() || null;
}

export function trackingUrl(publicToken: string): string {
  return `${appUrl()}/r/${publicToken}`;
}

/**
 * Autopilot runs the no-human tickets on the Claude API. It is on when a key is
 * present, or when AUTOPILOT=on (for a local `ant auth login` profile, which
 * leaves no environment variable to detect). AUTOPILOT=off always wins.
 */
export function autopilotEnabled(): boolean {
  const flag = process.env.AUTOPILOT?.trim().toLowerCase();
  if (flag === "off") return false;
  if (flag === "on") return true;
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim());
}

/** Whether autopilot also sends what it writes (free plan, final briefing) to the customer. */
export function autopilotAutoSend(): boolean {
  return process.env.AUTOPILOT_AUTO_SEND?.trim().toLowerCase() !== "off";
}

export function autopilotModel(): string {
  return process.env.AUTOPILOT_MODEL?.trim() || "claude-opus-5-5";
}

export function cronSecret(): string | null {
  return process.env.CRON_SECRET?.trim() || null;
}

/**
 * The AI assistant may approve Pickle's tickets in the operator's place.
 * Off unless ASSISTANT_APPROVE=reservations: then it approves phone reservations
 * that are paid for, carry no spending authority and pass its checks, and hands
 * everything else to the operator. Purchases and urgent calls always stay human.
 */
export function assistantApproves(): boolean {
  // Without a connected execution tool the operator makes the call, so there is nothing to approve on their behalf.
  return process.env.ASSISTANT_APPROVE?.trim().toLowerCase() === "reservations" && autopilotEnabled() && Boolean(executorDispatchUrl());
}

/** Where an approved Pickle instruction is POSTed, so nobody has to paste it. */
export function executorDispatchUrl(): string | null {
  return process.env.EXECUTOR_DISPATCH_URL?.trim() || null;
}

/** Sent as a Bearer token with every hand-off so the receiver can tell it is us. */
export function executorDispatchSecret(): string | null {
  return process.env.EXECUTOR_DISPATCH_SECRET?.trim() || null;
}

export function automationEnabled(): boolean {
  return autopilotEnabled() || Boolean(executorDispatchUrl());
}
