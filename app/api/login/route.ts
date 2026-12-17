import { clientIp, browserLabel, viewerCountry } from '@/lib/audit';
import { BASE_PATH, relativeRedirect } from '@/lib/base-path';
import { log } from '@/lib/log';
import { recordLogin } from '@/lib/metrics';
import { SESSION_COOKIE, cleanName, credentialsMatch, newSessionValue } from '@/lib/session';

/**
 * Sign in with the shared demo login. Every attempt writes one `snap.login`
 * line (the audit trail, decision D28): the outcome, the IP address and a
 * browser label, and on success the session id and the optional name. Never
 * the password or the cookie.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  const seen = {
    ip: clientIp(request.headers),
    browser: browserLabel(request.headers.get('user-agent')),
    country: viewerCountry(request.headers),
  };

  if (!credentialsMatch(username, password)) {
    recordLogin('bad_credentials');
    log.warn('snap.login', { outcome: 'bad_credentials', ...seen });
    return relativeRedirect('/login?error=1');
  }
  const name = cleanName(String(form.get('name') ?? ''));
  if (name === null) {
    recordLogin('invalid_name');
    log.warn('snap.login', { outcome: 'invalid_name', ...seen });
    return relativeRedirect('/login?error=name');
  }

  const { value, expires, info } = newSessionValue(name);
  recordLogin('ok');
  log.info('snap.login', { outcome: 'ok', name: info.name || null, session: info.id, ...seen });
  const res = relativeRedirect('');
  // Scoped to /snap: on app.vaultry.app the cookie never reaches Vaultry's
  // own routes, and CloudFront forwards only this cookie to Snap.
  res.headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${value}; Path=${BASE_PATH}; Expires=${expires.toUTCString()}; HttpOnly; Secure; SameSite=Lax`,
  );
  return res;
}
