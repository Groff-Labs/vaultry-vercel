import { NextResponse } from 'next/server';
import { SESSION_COOKIE, credentialsMatch, newSessionValue } from '@/lib/session';

export async function POST(request: Request) {
  const form = await request.formData();
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  const base = new URL(request.url);
  if (!credentialsMatch(username, password)) {
    return NextResponse.redirect(new URL('/login?error=1', base), 303);
  }
  const { value, expires } = newSessionValue();
  const res = NextResponse.redirect(new URL('/', base), 303);
  res.cookies.set(SESSION_COOKIE, value, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires });
  return res;
}
