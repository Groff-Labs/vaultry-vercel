/**
 * Demo sign-in (decision D4): one shared test user, so a reviewer can reach
 * the app without an account. The session is an HMAC-signed cookie
 * ("<expiry>.<signature>"), checked in every route and page that needs it,
 * not only in a proxy, so a matcher mistake can't open a route. proxy.ts
 * also redirects a signed-out page load early, for the experience only.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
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

/** Who a session belongs to, for the audit trail: a random id per sign-in and the optional name. */
export interface SessionInfo {
  id: string;
  name: string;
}

const NAME_MAX = 40;
const NAME_PATTERN = /^[\p{L}\p{N} .'-]*$/u;

/**
 * The optional "Your name" on the sign-in form: trimmed, at most 40
 * characters, letters, numbers, spaces and . ' - only. Returns null when it
 * isn't acceptable; an empty name is fine.
 */
export function cleanName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (Array.from(name).length > NAME_MAX || !NAME_PATTERN.test(name)) return null;
  return name;
}

// Format "v2.<expiry>.<id>.<name, base64url>.<signature>": the HMAC covers
// every field before the signature, so neither the name nor the id can be
// changed without the secret. Sessions in the older "<expiry>.<signature>"
// form are refused, so people simply sign in again.
const VERSION = 'v2';

export function newSessionValue(name = '', now = Date.now()): { value: string; expires: Date; info: SessionInfo } {
  const expiry = String(now + SESSION_MS);
  const id = randomBytes(6).toString('base64url');
  const payload = `${VERSION}.${expiry}.${id}.${Buffer.from(name, 'utf8').toString('base64url')}`;
  return { value: `${payload}.${sign(payload)}`, expires: new Date(now + SESSION_MS), info: { id, name } };
}

/** The session's id and name, or null when the value is missing, forged, malformed or expired. */
export function readSession(value: string | undefined, now = Date.now()): SessionInfo | null {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 5 || parts[0] !== VERSION) return null;
  const [, expiry, id, encodedName, signature] = parts;
  if (!expiry || !id || !signature) return null;
  if (!safeEqual(signature, sign(`${VERSION}.${expiry}.${id}.${encodedName}`))) return null;
  if (!(Number(expiry) > now)) return null;
  const name = Buffer.from(encodedName, 'base64url').toString('utf8');
  return cleanName(name) === name ? { id, name } : null;
}

export function isValidSession(value: string | undefined, now = Date.now()): boolean {
  return readSession(value, now) !== null;
}

export async function hasSession(): Promise<boolean> {
  return (await currentSession()) !== null;
}

/** The signed-in session's id and name, or null. */
export async function currentSession(): Promise<SessionInfo | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  // The expiry check reads the clock. With Cache Components a page may only
  // do that at request time, so tell Next.js an IO read follows.
  await io();
  return readSession(value);
}
