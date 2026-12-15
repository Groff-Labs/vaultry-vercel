/**
 * One JSON object per line, so Vercel's log search can filter on any
 * field (`vercel logs --query`). Every line carries the event name and,
 * where there is one, the run id, which ties logs to a Workflow run and
 * its trace. Never log field values, photo data, tokens or credentials.
 */
import { getWorkflowMetadata } from 'workflow';

type Fields = Record<string, string | number | boolean | null | undefined>;

/** The current Workflow run's id, when this code runs inside one. */
function runId(): string | undefined {
  try {
    return getWorkflowMetadata().workflowRunId;
  } catch {
    return undefined;
  }
}

function line(level: 'info' | 'warn' | 'error', event: string, fields: Fields) {
  const entry = JSON.stringify({ level, event, service: 'vaultry-snap', runId: runId(), ...fields });
  if (level === 'error') console.error(entry);
  else if (level === 'warn') console.warn(entry);
  else console.log(entry);
}

export const log = {
  info: (event: string, fields: Fields = {}) => line('info', event, fields),
  warn: (event: string, fields: Fields = {}) => line('warn', event, fields),
  error: (event: string, fields: Fields = {}) => line('error', event, fields),
};
