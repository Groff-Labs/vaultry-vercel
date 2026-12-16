/**
 * Demo sign-in (decision D4): one shared test user, so a reviewer can reach
 * the app without an account. The session is an HMAC-signed cookie
 * ("<expiry>.<signature>"), checked in every route and page that needs it,
 * not only in a proxy, so a matcher mistake can't open a route. proxy.ts
 * also redirects a signed-out page load early, for the experience only.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { io } from 'next/cache';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'snap_session';
const SESSION_MS = 8 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.SNAP_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SNAP_SESSION_SECRET must be set (32+ characters)');
  return s;
}

function sign(value: string): string {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Constant-time check of the shared demo credentials. */
export function credentialsMatch(username: string, password: string): boolean {
  const u = process.env.SNAP_DEMO_USERNAME ?? '';
  const p = process.env.SNAP_DEMO_PASSWORD ?? '';
  if (!u || !p) return false;
  // Both comparisons always run, so timing doesn't reveal which one failed.
  const userOk = safeEqual(username, u);
  const passOk = safeEqual(password, p);
  return userOk && passOk;
}

export function newSessionValue(now = Date.now()): { value: string; expires: Date } {
  const expiry = String(now + SESSION_MS);
  return { value: `${expiry}.${sign(expiry)}`, expires: new Date(now + SESSION_MS) };
}

export function isValidSession(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [expiry, signature] = value.split('.');
  if (!expiry || !signature || !safeEqual(signature, sign(expiry))) return false;
  return Number(expiry) > now;
}

export async function hasSession(): Promise<boolean> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  // The expiry check reads the clock. With Cache Components a page may only
  // do that at request time, so tell Next.js an IO read follows.
  await io();
  return isValidSession(value);
}
