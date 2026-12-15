import { BASE_PATH, relativeRedirect } from '@/lib/base-path';
import { SESSION_COOKIE, credentialsMatch, newSessionValue } from '@/lib/session';

export async function POST(request: Request) {
  const form = await request.formData();
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  if (!credentialsMatch(username, password)) {
    return relativeRedirect('/login?error=1');
  }
  const { value, expires } = newSessionValue();
  const res = relativeRedirect('');
  // Scoped to /snap: on app.vaultry.app the cookie never reaches Vaultry's
  // own routes, and CloudFront forwards only this cookie to Snap.
  res.headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${value}; Path=${BASE_PATH}; Expires=${expires.toUTCString()}; HttpOnly; Secure; SameSite=Lax`,
  );
  return res;
}
