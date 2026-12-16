/**
 * The only module that talks to Vaultry. It calls Vaultry's intake API
 * (/api/v1/intake, ADR-025 in Vaultry) with this deployment's Vercel OIDC
 * token, exchanged for the custom audience Vaultry accepts. No shared
 * secret exists: Vaultry verifies the token's signature, issuer, audience,
 * Vercel team and project ids and environment.
 *
 * Errors are sorted for the Workflow runtime: 409 (same key still in
 * flight), 429 and 5xx retry; any other 4xx is a FatalError, because
 * retrying a request Vaultry rejected can't succeed.
 */
import { getVercelOidcToken } from '@vercel/oidc';
import { FatalError, RetryableError } from 'workflow';
import { log } from '@/lib/log';
import { recordVaultryCall, vaultryOutcome } from '@/lib/metrics';
import type { BookRecord, CardCandidate, ComicCandidate, PsaRecord, VinRecord } from '@/lib/run-events';

const AUDIENCE = process.env.VAULTRY_INTAKE_AUDIENCE ?? 'vaultry-intake';

function baseUrl(): string {
  const url = process.env.VAULTRY_API_URL;
  if (!url) throw new FatalError('VAULTRY_API_URL is not set');
  return url.replace(/\/$/, '');
}

/** Where a Vaultry path opens in the Vaultry web app. */
export function vaultryUrl(path: string): string {
  return `${baseUrl()}${path}`;
}

/** A bounded name for the metric tag: the route, not the ids in it. */
function operationOf(method: string, path: string): string {
  if (path.startsWith('/lookups/')) return 'lookup';
  if (path.endsWith('/photos')) return 'attach_photo';
  if (path === '/items') return 'create_item';
  return `${method.toLowerCase()}${path.replace(/\/[^/]+$/, '')}` || 'other';
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? 'GET';
  const operation = operationOf(method, path);
  const token = await getVercelOidcToken({ audience: AUDIENCE });
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/api/v1/intake${path}`, { ...init, headers, signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    recordVaultryCall(operation, 0, performance.now() - started);
    log.warn('vaultry.call_failed', { operation, error: error instanceof Error ? error.name : 'unknown' });
    throw error;
  }
  const ms = Math.round(performance.now() - started);
  recordVaultryCall(operation, res.status, ms);
  const body = (await res.json().catch(() => ({}))) as { data?: T; error?: string; code?: string };
  if (res.ok) return body.data as T;

  if (vaultryOutcome(operation, res.status) === 'miss') {
    // No record at the provider: expected, and the run carries on without it.
    log.info('vaultry.lookup_miss', { status: res.status, ms });
  } else {
    log.warn('vaultry.call_rejected', { operation, status: res.status, code: body.code ?? null, ms });
  }
  const message = `Vaultry ${res.status} on ${method} ${path}: ${body.error ?? 'no body'}`;
  if (res.status === 409 || res.status === 429 || res.status >= 500) {
    const retryAfter = Number(res.headers.get('retry-after'));
    throw new RetryableError(message, Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfter: retryAfter * 1000 } : undefined);
  }
  throw new FatalError(message);
}

export interface VaultryCollection {
  id: string;
  name: string;
  collectionTypeId: string;
  itemCount: number;
}

export interface CreatedItem {
  replayed: boolean;
  item: { id: string; name: string; collectionId: string; collectionTypeId: string; path: string; createdAt: string };
}

export const vaultry = {
  listCollections: () => call<VaultryCollection[]>('/collections'),

  createItem: (
    body: { collectionId: string; item: { name: string; description?: string }; details: Record<string, unknown> },
    idempotencyKey: string,
  ) =>
    call<CreatedItem>('/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),

  attachPhoto: (itemId: string, photo: Blob, filename: string) => {
    const form = new FormData();
    form.append('file', photo, filename);
    return call<{ id: string; itemId: string; isPrimary: boolean }>(`/items/${itemId}/photos`, { method: 'POST', body: form });
  },

  searchCards: (source: 'scryfall' | 'pokemon-tcg', q: string) =>
    call<CardCandidate[]>(`/lookups/${source}?q=${encodeURIComponent(q)}`),

  searchComics: (q: string) => call<ComicCandidate[]>(`/lookups/comic-vine?q=${encodeURIComponent(q)}`),

  /** One record, or a FatalError when Vaultry has none (404): the enrich step treats both as optional. */
  lookupBook: (isbn: string) => call<BookRecord>(`/lookups/isbn/${encodeURIComponent(isbn)}`),

  /**
   * One PSA record by cert number. Vaultry answers 503 when the demo
   * tenant has no PSA entitlement; the enrich step treats that like any
   * lookup failure and keeps what the model read from the slab label.
   */
  lookupPsa: (cert: string) => call<PsaRecord>(`/lookups/psa/${encodeURIComponent(cert)}`),

  /** NHTSA's decode of a VIN; Vaultry answers 404 when NHTSA decodes nothing. */
  lookupVin: (vin: string) => call<VinRecord>(`/lookups/vin/${encodeURIComponent(vin)}`),
};
