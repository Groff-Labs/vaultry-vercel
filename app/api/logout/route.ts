import { clientIp, browserLabel } from '@/lib/audit';
import { BASE_PATH, relativeRedirect } from '@/lib/base-path';
import { log } from '@/lib/log';
import { SESSION_COOKIE, readSession } from '@/lib/session';

export async function POST(request: Request) {
  const cookie = request.headers.get('cookie') ?? '';
  const value = cookie.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  const session = readSession(value);
  log.info('snap.logout', {
    session: session?.id ?? null,
    name: session?.name || null,
    ip: clientIp(request.headers),
    browser: browserLabel(request.headers.get('user-agent')),
  });
  const res = relativeRedirect('/login');
  res.headers.append('Set-Cookie', `${SESSION_COOKIE}=; Path=${BASE_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return res;
}
