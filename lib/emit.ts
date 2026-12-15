import { getWritable } from 'workflow';
import type { RunEvent } from '@/lib/run-events';

/**
 * Append one event to the run's stream. Streams can only be written from a
 * step (a workflow function replays, and stream writes are not in its event
 * log), so every caller is a "use step" function.
 */
export async function emit(event: RunEvent): Promise<void> {
  const writer = getWritable<RunEvent & { at: string }>().getWriter();
  try {
    await writer.write({ ...event, at: new Date().toISOString() });
  } finally {
    writer.releaseLock();
  }
}
