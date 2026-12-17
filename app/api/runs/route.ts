import { head } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { start } from 'workflow/api';
import { z } from 'zod';
import { log } from '@/lib/log';
import { RUN_LABEL, short } from '@/lib/run-labels';
import { currentSession } from '@/lib/session';
import { intakeWorkflow } from '@/workflows/intake';
import { PHOTO_MAX_BYTES, PHOTO_MAX_COUNT, PHOTO_PATHNAME, PHOTO_TYPES } from '@/lib/photos';

const StartSchema = z
  .object({
    /** One photo: the original shape, still what a single photo sends. */
    pathname: z.string().regex(PHOTO_PATHNAME).optional(),
    /** One to four photos of the same item, first one first. */
    pathnames: z.array(z.string().regex(PHOTO_PATHNAME)).min(1).max(PHOTO_MAX_COUNT).optional(),
    simulateLostResponse: z.boolean().optional(),
  })
  .refine((b) => (b.pathname === undefined) !== (b.pathnames === undefined), 'Send pathname or pathnames, not both');

/** Start one intake run for one to four photos of an item, already in Blob. */
export async function POST(request: Request) {
  const session = await currentSession();
  if (!session) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const by = session.name || 'reviewer';
  const parsed = StartSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const pathnames = parsed.data.pathnames ?? [parsed.data.pathname as string];
  if (new Set(pathnames).size !== pathnames.length) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  // Trust Blob's record of each file, not the browser's word for it.
  const blobs = await Promise.all(pathnames.map((p) => head(p).catch(() => null)));
  if (blobs.some((b) => !b || !PHOTO_TYPES.includes(b.contentType) || b.size > PHOTO_MAX_BYTES)) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 400 });
  }
  const photos = blobs.map((b) => ({ pathname: b!.pathname, contentType: b!.contentType }));
  const blob = blobs[0]!;

  const run = await start(intakeWorkflow, [{
    photos,
    tenant: 'vaultry-snap-demo',
    simulateLostResponse: parsed.data.simulateLostResponse === true,
  }], {
    // Plaintext, for the history page: the run's own input is encrypted.
    attributes: { [RUN_LABEL.photo]: short(blob.pathname), [RUN_LABEL.by]: short(by), [RUN_LABEL.session]: session.id },
  });
  log.info('snap.run_started', {
    runId: run.runId,
    by,
    session: session.id,
    contentType: blob.contentType,
    bytes: blobs.reduce((sum, b) => sum + b!.size, 0),
    photos: photos.length,
    failureDemo: parsed.data.simulateLostResponse === true,
  });
  return NextResponse.json({ runId: run.runId }, { status: 202 });
}
