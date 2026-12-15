import { get } from '@vercel/blob';
import { PHOTO_PATHNAME } from '@/lib/photos';
import { hasSession } from '@/lib/session';

/** The uploaded photo, for the run page's preview. Private: session only, never cached by the CDN. */
export async function GET(request: Request) {
  if (!(await hasSession())) return new Response('Sign in first', { status: 401 });
  const pathname = new URL(request.url).searchParams.get('pathname') ?? '';
  if (!PHOTO_PATHNAME.test(pathname)) return new Response('Bad request', { status: 400 });
  const result = await get(pathname, { access: 'private', ifNoneMatch: request.headers.get('if-none-match') ?? undefined });
  if (!result) return new Response('Not found', { status: 404 });
  if (result.statusCode === 304) {
    return new Response(null, { status: 304, headers: { ETag: result.blob.etag, 'Cache-Control': 'private, no-cache' } });
  }
  return new Response(result.stream, {
    headers: {
      'Content-Type': result.blob.contentType,
      'X-Content-Type-Options': 'nosniff',
      ETag: result.blob.etag,
      'Cache-Control': 'private, no-cache',
    },
  });
}
