import { NextResponse } from 'next/server';
import { HookNotFoundError } from 'workflow/errors';
import { z } from 'zod';
import { hasSession } from '@/lib/session';
import { confirmHook } from '@/workflows/intake';

const BodySchema = z.object({ token: z.uuid(), confirmation: z.unknown() });

/**
 * Resume a waiting run with the person's decision. The hook token routes
 * the payload but proves nothing, so the session is checked first; the
 * hook's schema then rejects a malformed edit before the run sees it.
 */
export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- validated by the hook's schema
    await confirmHook.resume(parsed.data.token, parsed.data.confirmation as any);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof HookNotFoundError) {
      return NextResponse.json({ error: 'This run is no longer waiting for you' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Check the fields and try again' }, { status: 400 });
  }
}
