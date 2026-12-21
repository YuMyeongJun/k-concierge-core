import { appUrl } from "@/lib/env";
import "server-only";
import { db } from "@/lib/db";
import type { NotificationKind } from "@/lib/domain";

/**
 * Customer notification outbox.
 *
 * Every message is written to the `Notification` table first, then delivered by
 * the first provider that is configured:
 *
 *   1. Email through Resend            (RESEND_API_KEY + NOTIFY_FROM_EMAIL), email contacts only
 *   2. A relay webhook                 (NOTIFY_WEBHOOK_URL) — Make, Zapier, n8n, or your own
 *                                      WhatsApp / Instagram sender
 *   3. Neither configured              → status MANUAL: the operator sends it by hand from
 *                                      the control tower and marks it sent
 *
 * Delivery never throws. A failed send is recorded and can be retried.
 */

const TIMEOUT_MS = 8000;

type Outcome = { status: "SENT" | "MANUAL" | "FAILED"; provider: string | null; error: string | null };

async function deliver(notification: {
  id: string;
  kind: string;
  channel: string;
  recipient: string;
  subject: string | null;
  body: string;
  requestCode: string;
}): Promise<Outcome> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.NOTIFY_FROM_EMAIL?.trim();
  const relay = process.env.NOTIFY_WEBHOOK_URL?.trim();

  try {
    if (notification.channel === "EMAIL" && resendKey && from) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: [notification.recipient],
          // The sending address has no inbox; a customer's reply must reach a person.
          ...(replyTo() ? { reply_to: replyTo() } : {}),
          subject: notification.subject ?? `K-Concierge · ${notification.requestCode}`,
          text: notification.body,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return { status: "FAILED", provider: "resend", error: `Resend responded ${response.status}` };
      return { status: "SENT", provider: "resend", error: null };
    }

    if (relay) {
      const response = await fetch(relay, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "customer.notification",
          notificationId: notification.id,
          kind: notification.kind,
          channel: notification.channel,
          recipient: notification.recipient,
          subject: notification.subject,
          body: notification.body,
          requestCode: notification.requestCode,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return { status: "FAILED", provider: "webhook", error: `Relay responded ${response.status}` };
      return { status: "SENT", provider: "webhook", error: null };
    }
  } catch (error) {
    return {
      status: "FAILED",
      provider: notification.channel === "EMAIL" && resendKey && from ? "resend" : "webhook",
      error: error instanceof Error ? error.message.slice(0, 300) : "Delivery failed",
    };
  }

  return { status: "MANUAL", provider: null, error: null };
}

async function attempt(notificationId: string): Promise<void> {
  const notification = await db.notification.findUnique({
    where: { id: notificationId },
    include: { request: { select: { code: true } } },
  });
  if (!notification || notification.status === "SENT") return;

  const outcome = await deliver({ ...notification, requestCode: notification.request.code });
  await db.notification.update({
    where: { id: notificationId },
    data: {
      status: outcome.status,
      provider: outcome.provider,
      error: outcome.error,
      sentAt: outcome.status === "SENT" ? new Date() : null,
    },
  });
}

/** Queues a message to the customer of a request and tries to deliver it. */
export async function notifyCustomer(
  requestId: string,
  kind: NotificationKind,
  message: { subject: string; body: string },
): Promise<void> {
  try {
    const request = await db.request.findUnique({
      where: { id: requestId },
      select: { contactChannel: true, contactHandle: true },
    });
    if (!request) return;
    const notification = await db.notification.create({
      data: {
        requestId,
        kind,
        channel: request.contactChannel,
        recipient: request.contactHandle,
        subject: message.subject,
        body: message.body,
      },
    });
    await attempt(notification.id);
  } catch (error) {
    console.error("[notify] could not queue customer notification", error);
  }
}

export async function retryNotification(notificationId: string): Promise<void> {
  await attempt(notificationId);
}

/** Pings the operator (Slack-compatible incoming webhook). Silent when not configured. */
/** Where a customer's reply to a desk email goes. */
function replyTo(): string | null {
  return process.env.NOTIFY_REPLY_TO?.trim() || process.env.NEXT_PUBLIC_PRIVACY_CONTACT?.trim() || null;
}

/** Tells the operator something needs them: by chat webhook, by email (OPERATOR_EMAIL), or both. */
export async function alertOperator(text: string): Promise<void> {
  const email = process.env.OPERATOR_EMAIL?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.NOTIFY_FROM_EMAIL?.trim();
  if (email && resendKey && from) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [email], subject: text.slice(0, 120), text: `${text}\n\n${appUrl()}/admin` }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) console.error(`[notify] operator email failed: Resend responded ${response.status}`);
    } catch (error) {
      console.error("[notify] operator email failed", error);
    }
  }
  const url = process.env.OPERATOR_WEBHOOK_URL?.trim();
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error("[notify] operator alert failed", error);
  }
}
