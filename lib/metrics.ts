/**
 * Custom Metrics for Snap (Observability, `vercel metrics`). metric() is
 * synchronous and a no-op outside a Vercel Function, so local runs and
 * scripts are unaffected. Tags are bounded on purpose: outcome, step,
 * model, operation and status class, never run ids or field values.
 *
 *   snap.runs              1 per finished run, by outcome
 *   snap.ai.cost_usd       AI Gateway's measured cost, by step and model
 *   snap.ai.duration_ms    model call latency, by step and model
 *   snap.ai.fallback       1 when the Gateway served the fallback model
 *   snap.vaultry.duration_ms  intake API latency, by operation and status class
 */
import { metric } from '@vercel/functions';

export function recordRun(outcome: 'created' | 'discarded' | 'not_supported' | 'expired' | 'failed') {
  metric('snap.runs', 1, { outcome });
}

export function recordModelCall(step: string, call: { requestedModel: string; servedModel: string; ms: number }) {
  metric('snap.ai.duration_ms', call.ms, { step, model: call.servedModel });
  if (call.servedModel !== call.requestedModel) metric('snap.ai.fallback', 1, { step, model: call.servedModel });
}

export function recordModelCost(step: string, model: string, usd: number) {
  metric('snap.ai.cost_usd', usd, { step, model });
}

/**
 * What a call to Vaultry meant, for alerting: `ok` (2xx), `miss` (a catalog
 * lookup's 404: the provider has no record, an expected answer the run skips
 * past) or `error` (everything else, including network failures). The
 * "Vaultry intake errors" monitor counts `error` only.
 */
export function vaultryOutcome(operation: string, status: number): 'ok' | 'miss' | 'error' {
  if (status >= 200 && status < 300) return 'ok';
  if (operation === 'lookup' && status === 404) return 'miss';
  return 'error';
}

export function recordVaultryCall(operation: string, status: number, ms: number) {
  const statusClass = status === 0 ? 'network' : `${Math.floor(status / 100)}xx`;
  metric('snap.vaultry.duration_ms', ms, { operation, status: statusClass, outcome: vaultryOutcome(operation, status) });
}

/** One sign-in attempt, by outcome (bounded: ok, bad_credentials, invalid_name). */
export function recordLogin(outcome: 'ok' | 'bad_credentials' | 'invalid_name') {
  metric('snap.logins', 1, { outcome });
}
