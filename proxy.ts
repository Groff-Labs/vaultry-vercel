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
 */
import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { BASE_PATH } from '@/lib/base-path';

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

export function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.next();
  if (appPath(request).startsWith('/.well-known/workflow/')) return NextResponse.next();

  const expected = process.env.SNAP_ORIGIN_VERIFY;
  if (!expected) {
    console.error(JSON.stringify({ level: 'error', event: 'snap.origin_check_unconfigured', service: 'vaultry-snap' }));
    return new Response('Snap is not configured', { status: 503 });
  }

  const presented = request.headers.get(HEADER) ?? '';
  if (presented && safeEqual(presented, expected)) {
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
