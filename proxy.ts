/**
 * In production, Snap answers only requests that came through Vaultry's
 * CloudFront (app.vaultry.app/snap), which adds `x-snap-origin-verify` with
 * a secret only CloudFront and this project hold. So every request has
 * passed Vaultry's WAF, and nobody can reach Snap around it at
 * vaultry-snap.vercel.app. It is Snap's own secret, never the one that
 * guards Vaultry's API.
 *
 * - Fails closed: production without SNAP_ORIGIN_VERIFY answers 503.
 * - A person who opens the vercel.app address directly is redirected to
 *   the canonical one (SNAP_PUBLIC_URL); anything else without the header
 *   gets 403. A request that already came through CloudFront (it carries
 *   x-amz-cf-id) with a wrong or missing secret gets 403, never a redirect:
 *   redirecting it would send the browser back through CloudFront into a
 *   loop. Spoofing x-amz-cf-id only turns a redirect into a 403.
 * - Workflow's own queue callbacks (/.well-known/workflow/) don't come
 *   through CloudFront; the runtime authenticates them itself.
 * - Previews and local development aren't behind CloudFront; previews keep
 *   Vercel's own deployment protection.
 * - The header is removed before the request reaches the app, so it never
 *   lands in logs or traces.
 *
 * It also sends a signed-out visitor straight to /login before a page
 * renders. Without that, the page's prerendered shell (header, title,
 * "How it works") painted for a moment before the session check in the
 * streamed part redirected. This is for the experience only: every page
 * and route still checks the session itself (lib/session.ts), so a gap
 * here can't open anything.
 */
import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { BASE_PATH } from '@/lib/base-path';
import { SESSION_COOKIE, isValidSession } from '@/lib/session';
import { VIEWER_IP_HEADER } from '@/lib/audit';

const HEADER = 'x-snap-origin-verify';

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The path below /snap, whether or not Next has already removed the base path. */
function appPath(request: NextRequest): string {
  const p = request.nextUrl.pathname;
  return p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length) || '/' : p;
}

/** Pages that need a session. API routes answer 401 themselves; /login is public. */
function isProtectedPage(path: string): boolean {
  return path === '/' || path === '/runs' || path.startsWith('/runs/');
}

/**
 * A protected page requested without a valid session goes to /login at
 * once, before anything renders. That includes an in-app navigation after a
 * session expires; the router then loads the login page in full.
 */
function signInFirst(request: NextRequest): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!isProtectedPage(appPath(request))) return null;
  if (isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return null;
  return NextResponse.redirect(loginUrl(request), 307);
}

/**
 * Where /login lives for this visitor. A proxy redirect must be absolute.
 * In production that is the canonical address (SNAP_PUBLIC_URL), because the
 * host this deployment sees is the vercel.app origin CloudFront calls, not
 * app.vaultry.app. Elsewhere, the request's own origin.
 */
function loginUrl(request: NextRequest): string {
  const canonical = process.env.VERCEL_ENV === 'production' ? process.env.SNAP_PUBLIC_URL : undefined;
  if (canonical) return `${canonical.replace(/\/$/, '')}/login`;
  return `${request.nextUrl.origin}${BASE_PATH}/login`;
}

export function proxy(request: NextRequest) {
  if (appPath(request).startsWith('/.well-known/workflow/')) return NextResponse.next();
  if (process.env.VERCEL_ENV !== 'production') {
    // Not behind CloudFront: nothing vouches for a viewer IP header, so drop any a visitor sent.
    const headers = new Headers(request.headers);
    headers.delete(VIEWER_IP_HEADER);
    return signInFirst(request) ?? NextResponse.next({ request: { headers } });
  }

  const expected = process.env.SNAP_ORIGIN_VERIFY;
  if (!expected) {
    console.error(JSON.stringify({ level: 'error', event: 'snap.origin_check_unconfigured', service: 'vaultry-snap' }));
    return new Response('Snap is not configured', { status: 503 });
  }

  const presented = request.headers.get(HEADER) ?? '';
  if (presented && safeEqual(presented, expected)) {
    const signIn = signInFirst(request);
    if (signIn) return signIn;
    // The origin secret proves CloudFront sent this, so its viewer IP header
    // (set from the visitor's address at the edge) is kept for the audit log.
    const headers = new Headers(request.headers);
    headers.delete(HEADER);
    return NextResponse.next({ request: { headers } });
  }

  const viaCloudFront = request.headers.has('x-amz-cf-id');
  if (viaCloudFront) {
    console.error(JSON.stringify({ level: 'error', event: 'snap.origin_check_mismatch', service: 'vaultry-snap', presented: presented !== '' }));
    return new Response('Forbidden', { status: 403 });
  }
  const canonical = process.env.SNAP_PUBLIC_URL;
  if (canonical && (request.method === 'GET' || request.method === 'HEAD')) {
    return NextResponse.redirect(`${canonical.replace(/\/$/, '')}${appPath(request) === '/' ? '' : appPath(request)}${request.nextUrl.search}`, 308);
  }
  return new Response('Forbidden', { status: 403 });
}
