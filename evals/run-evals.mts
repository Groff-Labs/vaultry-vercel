/**
 * Field-accuracy and cost eval for Snap's classify and extract steps.
 *
 *   pnpm tsx --env-file=.env.local evals/run-evals.mts
 *   SNAP_EXTRACT_MODEL=anthropic/claude-haiku-5.5 pnpm tsx --env-file=.env.local evals/run-evals.mts
 *   EVAL_ONLY=comic-,book- pnpm tsx --env-file=.env.local evals/run-evals.mts   # only files starting with these
 *
 * Uses the app's own classifyPhoto and extract functions, so it
 * measures what production runs (same prompts, schemas, Gateway options).
 * Paid: about one cent per photo on the default models. Writes
 * evals/results/<model-slug>.json (a filtered run writes
 * <model-slug>.only-<prefixes>.json, so it never replaces a full run) and
 * prints a summary.
 *
 * Scoring rules live in labels.json (`_policy`) and below; see README.md.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gateway } from 'ai';
import { classifyPhoto, extractBook, extractCard, extractCoin, extractComic, type CallInfo } from '@/lib/ai/vision';
import { MODELS } from '@/lib/ai/models';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONCURRENCY = 3;

type Rule =
  | { equals: string | number }
  | { oneOf: string[] }
  | { contains: string[] }
  | { cents: number }
  | { range: [number, number] }
  | { null: true };

const EXTRACT = { coin: extractCoin, trading_card: extractCard, comic_book: extractComic, book: extractBook } as const;
/** The per-field key prefix in the summary. */
const PREFIX = { coin: 'coin', trading_card: 'card', comic_book: 'comic', book: 'book' } as const;

interface Label {
  kind: keyof typeof EXTRACT;
  fields: Record<string, Rule>;
}

// ------------------------------------------------------------ normalization

/** Lowercase, punctuation to spaces, single spaces. "Frank 'Home Run' Baker" -> "frank home run baker". */
export function norm(v: unknown): string {
  return String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9½ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBlank(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  const n = norm(v);
  return n === '' || n === 'none' || n === 'no mint mark' || n === 'n a';
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, five: 5, ten: 10, twenty: 20, 'twenty five': 25, fifty: 50,
};

/**
 * A denomination string to a value in cents, or null if unreadable.
 * Accepts "$1", "$1.00", "1 dollar", "One Dollar", "$2.50", "2 1/2 dollars",
 * "2½ dollars", "1 cent", "1c", "5 cents", "Five Cents", "one dime",
 * "quarter dollar", "half dollar", "quarter eagle", "nickel", "penny".
 */
export function toCents(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const raw = String(v).toLowerCase().replace(/-/g, ' ').trim();
  let m = raw.match(/\$\s*(\d+(?:\.\d+)?)/);
  if (m) return Math.round(Number(m[1]) * 100);
  m = raw.match(/(\d+)\s*(?:1\/2|½)\s*dollars?/);
  if (m) return Number(m[1]) * 100 + 50;
  m = raw.match(/(\d+(?:\.\d+)?)\s*(?:cents?|c|¢)\b/);
  if (m) return Math.round(Number(m[1]));
  m = raw.match(/(\d+(?:\.\d+)?)\s*dollars?/);
  if (m) return Math.round(Number(m[1]) * 100);
  for (const [word, n] of Object.entries(WORD_NUMBERS).sort((a, b) => b[0].length - a[0].length)) {
    if (new RegExp(`\\b${word}\\s+dollars?\\b`).test(raw)) return n * 100;
    if (new RegExp(`\\b${word}\\s+cents?\\b`).test(raw)) return n;
  }
  if (/quarter\s+eagle/.test(raw)) return 250;
  if (/half\s+dollar/.test(raw)) return 50;
  if (/\bquarter\b/.test(raw)) return 25;
  if (/\bdime\b/.test(raw)) return 10;
  if (/\bnickel\b/.test(raw)) return 5;
  if (/\bpenny\b|\bcent\b/.test(raw)) return 1;
  return null;
}

function containsWords(haystack: string, needle: string): boolean {
  return new RegExp(`(^| )${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(haystack);
}

export function score(rule: Rule, predicted: unknown): boolean {
  if ('null' in rule) return isBlank(predicted);
  if (isBlank(predicted)) return false;
  if ('equals' in rule) {
    return typeof rule.equals === 'number'
      ? Number(predicted) === rule.equals
      : norm(predicted) === norm(rule.equals);
  }
  if ('oneOf' in rule) {
    const p = norm(predicted);
    return rule.oneOf.some((ok) => p === norm(ok) || containsWords(p, norm(ok)));
  }
  if ('contains' in rule) {
    const p = norm(predicted);
    return rule.contains.every((part) => p.includes(norm(part)));
  }
  if ('cents' in rule) return toCents(predicted) === rule.cents;
  if ('range' in rule) {
    const n = Number(predicted);
    return Number.isInteger(n) && n >= rule.range[0] && n <= rule.range[1];
  }
  return false;
}

// ------------------------------------------------------------------- run

async function priceOf(call: CallInfo | null): Promise<number | null> {
  if (!call?.generationId) return null;
  for (let i = 0; i < 8; i += 1) {
    try {
      return (await gateway.getGenerationInfo({ id: call.generationId })).totalCost;
    } catch {
      await new Promise((r) => setTimeout(r, 500 * 2 ** Math.min(i, 3)));
    }
  }
  return null;
}

interface PhotoResult {
  photo: string;
  expectedKind: Label['kind'];
  predictedKind: string | null;
  fields: Record<string, { expected: Rule; predicted: unknown; correct: boolean }>;
  classify: (CallInfo & { costUsd: number | null }) | null;
  extract: (CallInfo & { costUsd: number | null }) | null;
  error: string | null;
}

async function evalPhoto(file: string, label: Label): Promise<Omit<PhotoResult, 'classify' | 'extract'> & { classifyCall: CallInfo | null; extractCall: CallInfo | null }> {
  const data = new Uint8Array(await readFile(join(HERE, 'photos', file)));
  const photo = { data, mediaType: 'image/jpeg' };
  let predictedKind: string | null = null;
  let proposal: Record<string, unknown> | null = null;
  let classifyCall: CallInfo | null = null;
  let extractCall: CallInfo | null = null;
  let error: string | null = null;
  try {
    const c = await classifyPhoto(photo, 'eval');
    predictedKind = c.kind;
    classifyCall = c.call;
    // Extract with the expected kind's schema even if classify was wrong, so
    // the two steps are scored independently.
    const e = await EXTRACT[label.kind](photo, 'eval');
    proposal = e.proposal as Record<string, unknown>;
    extractCall = e.call;
  } catch (err) {
    error = err instanceof Error ? err.message.slice(0, 300) : String(err);
  }
  const fields = Object.fromEntries(
    Object.entries(label.fields).map(([name, rule]) => {
      const predicted = proposal?.[name] ?? null;
      return [name, { expected: rule, predicted, correct: proposal ? score(rule, predicted) : false }];
    }),
  );
  return { photo: file, expectedKind: label.kind, predictedKind, fields, classifyCall, extractCall, error };
}

async function main() {
  const labels = JSON.parse(await readFile(join(HERE, 'labels.json'), 'utf8')) as { photos: Record<string, Label> };
  const only = (process.env.EVAL_ONLY ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  const entries = Object.entries(labels.photos).filter(([file]) => only.length === 0 || only.some((p) => file.startsWith(p)));
  const started = Date.now();

  const partial: Awaited<ReturnType<typeof evalPhoto>>[] = [];
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const batch = entries.slice(i, i + CONCURRENCY);
    partial.push(...(await Promise.all(batch.map(([file, label]) => evalPhoto(file, label)))));
    process.stderr.write(`  ${partial.length}/${entries.length} photos\n`);
  }

  // Price every call at the end, once the Gateway has recorded them.
  const results: PhotoResult[] = await Promise.all(
    partial.map(async ({ classifyCall, extractCall, ...r }) => ({
      ...r,
      classify: classifyCall ? { ...classifyCall, costUsd: await priceOf(classifyCall) } : null,
      extract: extractCall ? { ...extractCall, costUsd: await priceOf(extractCall) } : null,
    })),
  );

  const perField: Record<string, { correct: number; total: number }> = {};
  for (const r of results) {
    for (const [name, f] of Object.entries(r.fields)) {
      const key = `${PREFIX[r.expectedKind]}.${name}`;
      perField[key] ??= { correct: 0, total: 0 };
      perField[key].total += 1;
      if (f.correct) perField[key].correct += 1;
    }
  }
  const allFields = Object.values(perField).reduce((a, f) => ({ correct: a.correct + f.correct, total: a.total + f.total }), { correct: 0, total: 0 });
  const costs = results.map((r) => (r.classify?.costUsd ?? 0) + (r.extract?.costUsd ?? 0));
  const priced = results.filter((r) => r.classify?.costUsd != null && r.extract?.costUsd != null).length;
  const latencies = results.filter((r) => r.classify && r.extract).map((r) => r.classify!.ms + r.extract!.ms);
  const summary = {
    extractModel: MODELS.extract,
    classifyModel: MODELS.classify,
    photos: results.length,
    classification: { correct: results.filter((r) => r.predictedKind === r.expectedKind).length, total: results.length },
    perField,
    allFields,
    fieldAccuracy: allFields.correct / allFields.total,
    totalCostUsd: costs.reduce((a, b) => a + b, 0),
    meanCostPerItemUsd: costs.reduce((a, b) => a + b, 0) / results.length,
    pricedItems: priced,
    meanLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
    fallbackUsed: results.filter((r) => r.extract && r.extract.servedModel !== r.extract.requestedModel).length,
    errors: results.filter((r) => r.error).map((r) => ({ photo: r.photo, error: r.error })),
    wallClockMs: Date.now() - started,
  };

  const slug = MODELS.extract.replace(/[^a-z0-9.]+/gi, '-') + (only.length ? `.only-${only.map((p) => p.replace(/[^a-z0-9]+/gi, '')).join('-')}` : '');
  await mkdir(join(HERE, 'results'), { recursive: true });
  await writeFile(join(HERE, 'results', `${slug}.json`), `${JSON.stringify({ at: new Date().toISOString(), summary, results }, null, 2)}\n`);

  console.log(`\nExtract model: ${summary.extractModel} (classify: ${summary.classifyModel})`);
  console.log(`Classification: ${summary.classification.correct}/${summary.classification.total}`);
  for (const [k, f] of Object.entries(perField)) console.log(`  ${k.padEnd(24)} ${f.correct}/${f.total}`);
  console.log(`All fields: ${allFields.correct}/${allFields.total} (${(summary.fieldAccuracy * 100).toFixed(1)}%)`);
  console.log(`Cost: total $${summary.totalCostUsd.toFixed(4)}, mean per item $${summary.meanCostPerItemUsd.toFixed(4)} (${priced}/${results.length} priced)`);
  console.log(`Mean latency (classify + extract): ${summary.meanLatencyMs} ms; fallback used ${summary.fallbackUsed}x; errors ${summary.errors.length}`);
  for (const r of results) {
    const wrong = Object.entries(r.fields).filter(([, f]) => !f.correct);
    if (wrong.length || r.predictedKind !== r.expectedKind || r.error) {
      console.log(`  - ${r.photo}: ${r.predictedKind !== r.expectedKind ? `classified ${r.predictedKind}; ` : ''}${wrong.map(([n, f]) => `${n}=${JSON.stringify(f.predicted)}`).join(', ')}${r.error ? ` ERROR ${r.error}` : ''}`);
    }
  }
}

await main();
