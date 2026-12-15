import { BASE_PATH, relativeRedirect } from '@/lib/base-path';
import { SESSION_COOKIE } from '@/lib/session';

export async function POST() {
  const res = relativeRedirect('/login');
  res.headers.append('Set-Cookie', `${SESSION_COOKIE}=; Path=${BASE_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return res;
}
