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
