/**
 * Snap is served under /snap: on Vaultry's own domain (app.vaultry.app/snap,
 * a CloudFront behavior that routes to this Vercel project) and on its
 * vercel.app domain alike. next/link and the router add the prefix
 * themselves; plain fetch(), <img>/next/image src, form actions and
 * redirect Location headers don't, so they go through withBase().
 */
export const BASE_PATH = '/snap';

export function withBase(path: string): string {
  return `${BASE_PATH}${path}`;
}

/**
 * A redirect with a relative Location. Behind CloudFront this function sees
 * its own vercel.app host, so an absolute URL built from request.url would
 * send the person off Vaultry's domain; a relative one keeps whatever host
 * the browser used.
 */
export function relativeRedirect(path: string, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set('Location', withBase(path));
  return new Response(null, { ...init, status: 303, headers });
}
