"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { privacyCopy } from "@/lib/privacy-copy";
import type { SiteCopy } from "@/lib/site-copy";

type Channel = "EMAIL" | "WHATSAPP" | "INSTAGRAM";
type Done = { code: string; trackingPath: string | null };

/**
 * The request form on the landing page. Four fields, posted to the same
 * `POST /api/requests` intake as the full request app, so a visitor can send a
 * request without leaving the page. Dates, budget and plan live in the full app.
 */
export function QuickRequest({ locale, copy, fullHref }: { locale: Locale; copy: SiteCopy["quick"]; fullHref: string }) {
  const [form, setForm] = useState({ message: "", customerName: "", contactChannel: "EMAIL" as Channel, contactHandle: "", website: "" });
  const [consent, setConsent] = useState(false);
  const privacy = privacyCopy[locale];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const set = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
    setFailure(null);
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (!consent) {
      setErrors((current) => ({ ...current, privacyConsent: privacy.consentRequired }));
      setFailure(copy.errors.fields);
      return;
    }
    setSending(true);
    setFailure(null);
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, privacyConsent: consent, language: locale, plan: "PAY_PER_TASK" }),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok: boolean; code?: string; trackingPath?: string | null; error?: string; fieldErrors?: Record<string, string> }
        | null;
      if (response.ok && body?.ok && body.code) {
        setDone({ code: body.code, trackingPath: body.trackingPath ?? null });
      } else if (response.status === 429) {
        setFailure(copy.errors.rate);
      } else if (body?.fieldErrors) {
        setErrors(body.fieldErrors.privacyConsent ? { ...body.fieldErrors, privacyConsent: privacy.consentRequired } : body.fieldErrors);
        setFailure(copy.errors.fields);
      } else {
        setFailure(copy.errors.generic);
      }
    } catch {
      setFailure(copy.errors.network);
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="mk-quick mk-quick--done" role="status">
        <CircleCheck size={40} aria-hidden="true" />
        <h3>{copy.done.title}</h3>
        <p className="mk-quick__code">{done.code}</p>
        <p>{copy.done.line}</p>
        {done.trackingPath && (
          <Link href={done.trackingPath} className="mk-btn mk-btn--solid">
            {copy.done.track}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
      </div>
    );
  }

  const field = (key: "message" | "customerName" | "contactHandle") => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `quick-${key}-error` : undefined,
  });
  const error = (key: string) => errors[key] && <span id={`quick-${key}-error`} className="mk-quick__error">{errors[key]}</span>;

  return (
    <form className="mk-quick" onSubmit={submit} noValidate id="request">
      <label className="mk-quick__field mk-quick__field--wide">
        <span>{copy.message}</span>
        <textarea rows={3} maxLength={4000} required placeholder={copy.messagePlaceholder} value={form.message} onChange={(event) => set("message", event.target.value)} {...field("message")} />
        {error("message")}
      </label>
      <label className="mk-quick__field">
        <span>{copy.name}</span>
        <input type="text" autoComplete="name" maxLength={80} required value={form.customerName} onChange={(event) => set("customerName", event.target.value)} {...field("customerName")} />
        {error("customerName")}
      </label>
      <label className="mk-quick__field">
        <span>{copy.channel}</span>
        <select value={form.contactChannel} onChange={(event) => set("contactChannel", event.target.value)}>
          <option value="EMAIL">Email</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="INSTAGRAM">Instagram DM</option>
        </select>
      </label>
      <label className="mk-quick__field mk-quick__field--wide">
        <span>{copy.handle[form.contactChannel]}</span>
        <input
          type={form.contactChannel === "EMAIL" ? "email" : form.contactChannel === "WHATSAPP" ? "tel" : "text"}
          autoComplete={form.contactChannel === "EMAIL" ? "email" : form.contactChannel === "WHATSAPP" ? "tel" : "off"}
          maxLength={120}
          required
          placeholder={copy.handlePlaceholder[form.contactChannel]}
          value={form.contactHandle}
          onChange={(event) => set("contactHandle", event.target.value)}
          {...field("contactHandle")}
        />
        {error("contactHandle")}
      </label>
      <div className="mk-quick__consent">
        <label>
          <input
            type="checkbox"
            checked={consent}
            required
            aria-invalid={errors.privacyConsent ? true : undefined}
            aria-describedby="quick-consent-hint"
            onChange={(event) => {
              setConsent(event.target.checked);
              setErrors((current) => ({ ...current, privacyConsent: "" }));
              setFailure(null);
            }}
          />
          <span>{privacy.consentLabel}</span>
        </label>
        <p id="quick-consent-hint">
          {privacy.consentHint}{" "}
          <Link href={privacy.href} target="_blank">
            {privacy.consentLink}
          </Link>
        </p>
        {error("privacyConsent")}
      </div>
      {/* Honeypot: hidden from people, filled by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="mk-quick__trap" value={form.website} onChange={(event) => set("website", event.target.value)} />
      <div className="mk-quick__actions">
        <button type="submit" className="mk-btn mk-btn--solid" disabled={sending}>
          {sending ? copy.sending : copy.submit}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <Link href={fullHref} className="mk-quick__more">
          {copy.more}
        </Link>
      </div>
      {failure && <p className="mk-quick__error" role="alert">{failure}</p>}
      <p className="mk-quick__note">{copy.note}</p>
    </form>
  );
}
