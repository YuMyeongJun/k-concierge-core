import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminPassword, authSecret } from "@/lib/env";

/**
 * Single-operator admin auth: one password (ADMIN_PASSWORD), exchanged for a
 * signed, HTTP-only session cookie. There is no default password; with
 * ADMIN_PASSWORD unset, nobody can sign in.
 */

const COOKIE = "kc_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Changing the password or AUTH_SECRET invalidates every existing session. */
function signingKey(): Buffer | null {
  const password = adminPassword();
  if (!password) return null;
  return sha256(`kc-admin-session:${authSecret() ?? ""}:${password}`);
}

function sign(expires: number, key: Buffer): string {
  return createHmac("sha256", key).update(String(expires)).digest("base64url");
}

export function isAdminConfigured(): boolean {
  return adminPassword() != null;
}

export function verifyAdminPassword(candidate: string): boolean {
  const password = adminPassword();
  if (!password) return false;
  return timingSafeEqual(sha256(candidate), sha256(password));
}

/** Constant-time comparison for shared secrets such as webhook tokens. */
export function secretsMatch(candidate: string | null | undefined, expected: string | null): boolean {
  if (!candidate || !expected) return false;
  return timingSafeEqual(sha256(candidate), sha256(expected));
}

export async function startAdminSession(): Promise<void> {
  const key = signingKey();
  if (!key) throw new Error("ADMIN_PASSWORD is not set");
  const expires = Date.now() + SESSION_MS;
  (await cookies()).set(COOKIE, `${expires}.${sign(expires, key)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function endAdminSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const key = signingKey();
  if (!key) return false;
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  // The expiry check reads the clock, so it must run at request time and never inside a prerendered shell.
  await io();
  const [expiresRaw, signature] = value.split(".");
  const expires = Number(expiresRaw);
  if (!signature || !Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = Buffer.from(sign(expires, key));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** For pages: sends anyone who is not signed in to the login screen. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function assertAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}
