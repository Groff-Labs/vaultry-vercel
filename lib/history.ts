import { io } from 'next/cache';
import { parseWorkflowName } from 'workflow/observability';
import { getWorld } from 'workflow/runtime';
import { PHOTO_PATHNAME } from '@/lib/photos';
import { RUN_LABEL } from '@/lib/run-labels';

/** How a run ended, or where it is now, as the history page shows it. */
export type HistoryState = 'saved' | 'discarded' | 'expired' | 'failed' | 'not_supported' | 'waiting' | 'running' | 'cancelled' | 'finished';

export interface HistoryRun {
  runId: string;
  state: HistoryState;
  kind: string | null;
  name: string | null;
  /** The saved item in Vaultry, only an https URL. */
  itemUrl: string | null;
  /** The photo's Blob pathname, only if it matches Snap's upload pattern. */
  photo: string | null;
  /** Who started it: the name from the sign-in form, or "reviewer". */
  by: string | null;
  createdAt: string;
}

export interface HistoryPage {
  runs: HistoryRun[];
  /** Pass back as `?cursor=` for the next, older page. */
  nextCursor: string | null;
  /** When the list was read, for "5 min ago". */
  asOf: number;
}

const PAGE_SIZE = 25;

/** The shape this module reads from a listed run. */
export interface ListedRun {
  runId: string;
  status: string;
  workflowName: string;
  attributes?: Record<string, string>;
  createdAt: Date | string;
}

/**
 * Recent intake runs, newest first. Reads the Storage API with
 * `resolveData: 'none'`: run status and plaintext attributes only, never the
 * encrypted input, output or stream (see lib/run-labels.ts). The Analytics
 * API would also work, but it serves a plan-limited window that trails the
 * live state by a few seconds; this page should show a run the moment it starts.
 */
export async function listRuns(cursor?: string): Promise<HistoryPage> {
  // The clock is read below, which Cache Components allows only at request time.
  await io();
  const world = await getWorld();
  const page = await world.runs.list({
    resolveData: 'none',
    pagination: { limit: PAGE_SIZE, cursor, sortOrder: 'desc' },
  });
  return {
    runs: page.data.filter((run) => isIntakeRun(run.workflowName)).map(toHistoryRun),
    nextCursor: page.cursor ?? null,
    asOf: Date.now(),
  };
}

function isIntakeRun(workflowName: string): boolean {
  const parsed = parseWorkflowName(workflowName);
  return (parsed?.functionName ?? workflowName).endsWith('intakeWorkflow');
}

/** One listed run to a history row. Runs started before labels existed simply show fewer details. */
export function toHistoryRun(run: ListedRun): HistoryRun {
  const attrs = run.attributes ?? {};
  const item = attrs[RUN_LABEL.item];
  const photo = attrs[RUN_LABEL.photo];
  return {
    runId: run.runId,
    state: stateOf(run.status, attrs[RUN_LABEL.outcome], attrs[RUN_LABEL.phase]),
    kind: attrs[RUN_LABEL.kind] ?? null,
    name: attrs[RUN_LABEL.name] ?? null,
    itemUrl: item && /^https:\/\//.test(item) ? item : null,
    photo: photo && PHOTO_PATHNAME.test(photo) ? photo : null,
    by: attrs[RUN_LABEL.by] || null,
    createdAt: new Date(run.createdAt).toISOString(),
  };
}

function stateOf(status: string, outcome: string | undefined, phase: string | undefined): HistoryState {
  if (outcome === 'created') return 'saved';
  if (outcome === 'discarded' || outcome === 'expired' || outcome === 'not_supported' || outcome === 'failed') return outcome;
  if (status === 'failed') return 'failed';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed') return 'finished';
  return phase === 'waiting' ? 'waiting' : 'running';
}
