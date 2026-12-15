import { head } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { start } from 'workflow/api';
import { z } from 'zod';
import { log } from '@/lib/log';
import { RUN_LABEL, short } from '@/lib/run-labels';
import { hasSession } from '@/lib/session';
import { intakeWorkflow } from '@/workflows/intake';
import { PHOTO_MAX_BYTES, PHOTO_PATHNAME, PHOTO_TYPES } from '@/lib/photos';

const StartSchema = z.object({
  pathname: z.string().regex(PHOTO_PATHNAME),
  simulateLostResponse: z.boolean().optional(),
});

/** Start one intake run for a photo already in Blob. */
export async function POST(request: Request) {
  if (!(await hasSession())) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const parsed = StartSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  // Trust Blob's record of the file, not the browser's word for it.
  const blob = await head(parsed.data.pathname).catch(() => null);
  if (!blob || !PHOTO_TYPES.includes(blob.contentType) || blob.size > PHOTO_MAX_BYTES) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 400 });
  }

  const run = await start(intakeWorkflow, [{
    photoPathname: blob.pathname,
    contentType: blob.contentType,
    tenant: 'vaultry-snap-demo',
    simulateLostResponse: parsed.data.simulateLostResponse === true,
  }], {
    // Plaintext, for the history page: the run's own input is encrypted.
    attributes: { [RUN_LABEL.photo]: short(blob.pathname) },
  });
  log.info('snap.run_started', { runId: run.runId, contentType: blob.contentType, bytes: blob.size, failureDemo: parsed.data.simulateLostResponse === true });
  return NextResponse.json({ runId: run.runId }, { status: 202 });
}
