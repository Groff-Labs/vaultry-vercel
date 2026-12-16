/**
 * One durable run per item: classify, extract, enrich, wait for a person to
 * confirm, then create the item in Vaultry and attach its photos (one to four).
 *
 * Every side effect is a step, so the runtime records its result and a crash
 * or redeploy resumes from the last finished step instead of starting over
 * (no second paid model call, no second item). The model never writes to
 * Vaultry: it proposes fields, a person confirms or edits them, and only
 * then does code call Vaultry.
 */
import { gateway } from 'ai';
import { get } from '@vercel/blob';
import { FatalError, RetryableError, defineHook, getStepMetadata, getWorkflowMetadata, getWritable, setAttributes, sleep } from 'workflow';
import { EXTRACT_BY_KIND, classifyPhoto, type CallInfo, type Photo } from '@/lib/ai/vision';
import { emit } from '@/lib/emit';
import { plausibleIsbn } from '@/lib/isbn';
import { plausiblePsaCert } from '@/lib/psa';
import { applyRecord, vinFields } from '@/lib/records';
import { plausibleVin } from '@/lib/vin';
import { log } from '@/lib/log';
import { recordModelCall, recordModelCost, recordRun } from '@/lib/metrics';
import type { RunEvent, Stage } from '@/lib/run-events';
import { toAttributes, type RunLabels } from '@/lib/run-labels';
import { runPhotos, type RunPhoto } from '@/lib/run-input';
import type { BookProposal, CardProposal, CoinProposal, ComicProposal, StampProposal, BullionProposal, VehicleProposal, SupportedKind } from '@/lib/schemas';
import { ConfirmSchema } from '@/lib/schemas/confirm';
import { vaultry, vaultryUrl } from '@/lib/vaultry';
import { COLLECTION_TYPE, toVaultryItem } from '@/lib/vaultry-mapping';

export interface IntakeInput {
  /** The item's photos in private Blob, first one first (one to four). */
  photos?: RunPhoto[];
  /** Runs started before multi-photo support: one photo. runPhotos() reads both shapes. */
  photoPathname?: string;
  contentType?: string;
  /** For AI Gateway spend attribution. */
  tenant: string;
  /** Demo switch: lose Vaultry's first create response, to show the retry replays the same item. */
  simulateLostResponse?: boolean;
}

export const confirmHook = defineHook({ schema: ConfirmSchema });

/** How long a run waits for a person before it gives up. */
const CONFIRM_WINDOW = '24h';

export async function intakeWorkflow(input: IntakeInput) {
  'use workflow';
  // Steps retry on their own. If one still fails for good, tell the page
  // which stage and why, close the stream, then fail the run so the
  // Workflow dashboard shows it as failed too.
  const at: { stage: Stage } = { stage: 'classify' };
  try {
    return await runIntake(input, at);
  } catch (error) {
    await reportFailure(at.stage, error instanceof Error ? error.message : 'Unexpected error');
    throw error;
  }
}

async function runIntake(input: IntakeInput, at: { stage: Stage }) {
  // The run id is Vaultry's Idempotency-Key: a retried create returns the
  // item this run already made.
  const { workflowRunId } = getWorkflowMetadata();
  const photos = runPhotos(input);

  // The first photo is enough to tell what the item is; the rest help read it.
  const classified = await classifyStep(photos[0], input.tenant);
  if (classified.kind === 'other') {
    await finish({ type: 'done', outcome: 'not_supported' });
    return { outcome: 'not_supported' as const, kind: 'other' as const };
  }
  const kind = classified.kind;

  at.stage = 'extract';
  const extracted = await extractStep(photos, input.tenant, kind);
  at.stage = 'enrich';
  // Pricing and the catalog lookup don't depend on each other.
  const [enriched] = await Promise.all([
    enrichStep(kind, extracted.proposal),
    costStep([
      { step: 'classify', ...classified.call },
      { step: 'extract', ...extracted.call },
    ]),
  ]);

  // A record the run trusts over the model (a VIN decode) is applied before
  // the person sees the fields; other records are offered on the form.
  const proposal = enriched.applied ? applyRecord(extracted.proposal, enriched.applied) : extracted.proposal;

  at.stage = 'confirm';
  const token = await newConfirmToken();
  const hook = confirmHook.create({ token });
  await askForConfirmation(kind, proposal, token, enriched.matches, enriched.source);

  const decision = await Promise.race([hook, sleep(CONFIRM_WINDOW).then(() => null)]);
  if (!decision) {
    await finish({ type: 'done', outcome: 'expired' }, 'No check within 24 hours');
    return { outcome: 'expired' as const, kind, name: proposal.name };
  }
  if (decision.action === 'discard') {
    await finish({ type: 'done', outcome: 'discarded' }, 'Discarded');
    return { outcome: 'discarded' as const, kind, name: proposal.name };
  }

  at.stage = 'create';
  const created = await createStep(kind, decision.fields, workflowRunId, input.simulateLostResponse === true);
  at.stage = 'photo';
  // Each photo is its own step, in order, so the first becomes the item's
  // primary photo. The first behaves as it always has; a later one Vaultry
  // refuses (its photo cap, say) is reported, and never undoes the save.
  await photoStep(created.id, photos[0], photos.length === 1 ? 'Photo attached' : `Photo 1 of ${photos.length} attached`);
  let refused = 0;
  for (let i = 1; i < photos.length; i += 1) {
    try {
      await photoStep(created.id, photos[i], `Photo ${i + 1} of ${photos.length} attached`);
    } catch {
      refused += 1;
    }
  }
  if (refused > 0) await photosSummaryStep(photos.length - refused, photos.length);
  await finish({ type: 'done', outcome: 'created', item: created });
  return { outcome: 'created' as const, kind, name: created.name, item: created };
}

// ---------------------------------------------------------------- steps

async function loadPhoto({ pathname, contentType }: RunPhoto): Promise<Photo> {
  const result = await get(pathname, { access: 'private' });
  if (!result || result.statusCode !== 200) throw new FatalError(`Photo ${pathname} is not in Blob`);
  return { data: new Uint8Array(await new Response(result.stream).arrayBuffer()), mediaType: contentType };
}

async function classifyStep(photo: RunPhoto, tenant: string) {
  'use step';
  await emit({ type: 'stage', stage: 'classify', status: 'running' });
  const { kind, call } = await classifyPhoto(await loadPhoto(photo), tenant);
  recordModelCall('classify', call);
  log.info('snap.classified', { kind, model: call.servedModel, ms: call.ms });
  const label = KIND_LABEL[kind];
  await emit({ type: 'stage', stage: 'classify', status: 'done', detail: label });
  await labelRun({ kind });
  return { kind, call };
}

const NOT_SUPPORTED = 'Not something Snap catalogs yet';

const KIND_LABEL: Record<SupportedKind | 'other', string> = {
  coin: 'A coin',
  trading_card: 'A trading card',
  comic_book: 'A comic book',
  book: 'A book',
  stamp: 'A stamp',
  bullion: 'A bar or round of precious metal',
  vehicle: 'A vehicle',
  other: NOT_SUPPORTED,
};

type Proposal = CoinProposal | CardProposal | ComicProposal | BookProposal | StampProposal | BullionProposal | VehicleProposal;

async function extractStep(photos: RunPhoto[], tenant: string, kind: SupportedKind) {
  'use step';
  const { attempt } = getStepMetadata();
  await emit({ type: 'stage', stage: 'extract', status: attempt > 1 ? 'retrying' : 'running' });
  const loaded = await Promise.all(photos.map(loadPhoto));
  // One photo goes in alone, exactly as before multi-photo support.
  const { proposal, call } = await EXTRACT_BY_KIND[kind](loaded.length === 1 ? loaded[0] : loaded, tenant);
  const fellBack = call.servedModel !== call.requestedModel;
  recordModelCall('extract', call);
  log.info('snap.extracted', { kind, model: call.servedModel, fallback: fellBack, ms: call.ms, attempt, inferredFields: proposal.inferred.length });
  await emit({
    type: 'stage',
    stage: 'extract',
    status: 'done',
    detail: fellBack ? `Read by the fallback model (${call.servedModel})` : `${Object.keys(proposal).length - 1} fields proposed`,
  });
  await labelRun({ name: proposal.name });
  return { proposal: proposal as Proposal, call };
}

/**
 * Catalog matches from Vaultry's own lookups: PSA for a card in a PSA slab,
 * Scryfall or Pokemon TCG for other game cards, Comic Vine for comics, the
 * ISBN lookup for books that show one, NHTSA's decode for a readable VIN.
 * Optional: a failure skips it. Returns how many matches the page shows, and
 * any fields the run applies itself (a VIN decode).
 */
async function enrichStep(kind: SupportedKind, proposal: Proposal): Promise<{ matches: number; source?: string; applied?: Record<string, unknown> }> {
  'use step';
  const skip = async (detail: string) => {
    await emit({ type: 'stage', stage: 'enrich', status: 'skipped', detail });
    return { matches: 0 };
  };
  let applied: Record<string, unknown> | undefined;
  let lookup: { source: string; run: () => Promise<number> };
  const card = kind === 'trading_card' ? (proposal as CardProposal) : null;
  const psaCert = card ? plausiblePsaCert(card.gradingService, card.certificationNumber) : null;
  if (card && psaCert) {
    // A slab's cert number names exactly one card: PSA's record beats a name search.
    lookup = {
      source: 'psa',
      run: async () => {
        await emit({ type: 'psa_record', record: await vaultry.lookupPsa(psaCert) });
        return 1;
      },
    };
  } else if (card) {
    const source = card.kind === 'magic' ? 'scryfall' : card.kind === 'pokemon' ? 'pokemon-tcg' : null;
    if (!source) return skip('No catalog lookup for sports cards');
    lookup = {
      source,
      run: async () => {
        const cards = await vaultry.searchCards(source, [card.playerOrCharacter, card.cardNumber].filter(Boolean).join(' '));
        await emit({ type: 'candidates', source, cards });
        return cards.length;
      },
    };
  } else if (kind === 'comic_book') {
    const comic = proposal as ComicProposal;
    // Vaultry's Comic Vine search reads "#29" as the issue number and a year as the cover date.
    const query = [comic.series, comic.issueNumber ? `#${comic.issueNumber}` : null, comic.year].filter(Boolean).join(' ');
    lookup = {
      source: 'comic-vine',
      run: async () => {
        const comics = await vaultry.searchComics(query);
        await emit({ type: 'comic_candidates', comics });
        return comics.length;
      },
    };
  } else if (kind === 'book') {
    const isbn = plausibleIsbn((proposal as BookProposal).isbn);
    if (!isbn) return skip('No ISBN in the photo to look up');
    lookup = {
      source: 'isbn',
      run: async () => {
        await emit({ type: 'book_record', record: await vaultry.lookupBook(isbn) });
        return 1;
      },
    };
  } else if (kind === 'vehicle') {
    const vin = plausibleVin((proposal as VehicleProposal).vin);
    if (!vin) return skip('No complete VIN in the photo to decode');
    lookup = {
      source: 'vin',
      run: async () => {
        const record = await vaultry.lookupVin(vin);
        // NHTSA's decode is the source of truth for what it returns.
        applied = vinFields(record);
        await emit({ type: 'vin_record', record });
        return 1;
      },
    };
  } else {
    return skip(NO_LOOKUP[kind] ?? 'No catalog lookup for this kind');
  }

  await emit({ type: 'stage', stage: 'enrich', status: 'running' });
  try {
    const n = await lookup.run();
    const detail = lookup.source === 'vin'
      ? 'Decoded by NHTSA through Vaultry; applied to the fields'
      : `${n} ${n === 1 ? 'match' : 'matches'} from Vaultry's ${SOURCE_LABEL[lookup.source] ?? lookup.source} lookup`;
    await emit({ type: 'stage', stage: 'enrich', status: 'done', detail });
    return { matches: n, source: lookup.source, applied };
  } catch (err) {
    // Enrichment helps but isn't needed to save the item.
    const status = vaultryStatus(err);
    log.warn('snap.enrich_skipped', { source: lookup.source, status, error: err instanceof Error ? err.name : 'unknown' });
    return skip(skipNote(lookup.source, status, err));
  }
}

/** The HTTP status in a Vaultry error message ("Vaultry 503 on GET ..."), if any. */
function vaultryStatus(err: unknown): number | null {
  const m = err instanceof Error ? err.message.match(/^Vaultry (\d{3}) /) : null;
  return m ? Number(m[1]) : null;
}

/** What the page says when a lookup didn't help. The fields the model read stay either way. */
function skipNote(source: string, status: number | null, err: unknown): string {
  if (source === 'psa') {
    if (status === 503 || status === 403) return "PSA lookup isn't enabled for this demo; kept what was read from the slab label";
    if (status === 404) return 'PSA has no record for that cert number; kept what was read from the slab label';
    if (status === 429) return "PSA's daily lookup quota is used up; kept what was read from the slab label";
    return 'PSA lookup unavailable; kept what was read from the slab label';
  }
  if (source === 'vin') {
    if (status === 404) return "NHTSA couldn't decode that VIN; check it against the plate";
    return 'VIN decode unavailable; kept what was read from the photo';
  }
  return `Lookup unavailable: ${err instanceof Error ? err.message : 'error'}`;
}
enrichStep.maxRetries = 0;

const NO_LOOKUP: Partial<Record<SupportedKind, string>> = {
  coin: 'No catalog lookup for coins',
  stamp: 'No catalog lookup for stamps',
  bullion: 'No catalog lookup for bullion',
};

const SOURCE_LABEL: Record<string, string> = { scryfall: 'Scryfall', 'pokemon-tcg': 'Pokemon TCG', 'comic-vine': 'Comic Vine', isbn: 'ISBN', psa: 'PSA', vin: 'VIN' };

/** What the model calls cost, from AI Gateway's own record of each generation. */
async function costStep(calls: Array<CallInfo & { step: string }>) {
  'use step';
  const priced = await Promise.all(
    calls.map(async (call) => {
      if (!call.generationId) return { ...call, costUsd: null };
      // The Gateway records a generation a few seconds after it answers.
      for (let i = 0; i < 6; i += 1) {
        try {
          return { ...call, costUsd: (await gateway.getGenerationInfo({ id: call.generationId })).totalCost };
        } catch {
          await new Promise((r) => setTimeout(r, 500 * 2 ** Math.min(i, 3)));
        }
      }
      return { ...call, costUsd: null };
    }),
  );
  const totalUsd = priced.reduce((sum, c) => sum + (c.costUsd ?? 0), 0);
  for (const c of priced) if (c.costUsd != null) recordModelCost(c.step, c.servedModel, c.costUsd);
  log.info('snap.priced', { totalUsd, unpriced: priced.filter((c) => c.costUsd == null).length });
  await emit({ type: 'cost', calls: priced, totalUsd });
}
costStep.maxRetries = 0;

/** An unguessable hook token: made in a step, where crypto isn't seeded from the run id. */
async function newConfirmToken(): Promise<string> {
  'use step';
  return crypto.randomUUID();
}

/** What the confirm stage asks, by the lookup that found something. */
const PICK_PROMPT: Record<string, string> = {
  scryfall: 'Check the fields and pick a matching card',
  'pokemon-tcg': 'Check the fields and pick a matching card',
  'comic-vine': 'Check the fields and pick a matching issue',
  isbn: 'Check the fields against the catalog record',
  psa: "Check the fields against PSA's record",
  vin: 'Check the decoded fields against the vehicle',
};

async function askForConfirmation(kind: SupportedKind, proposal: Proposal, confirmToken: string, matchCount: number, source?: string) {
  'use step';
  const { inferred, ...fields } = proposal;
  await emit({ type: 'proposal', kind, fields, inferred, confirmToken });
  await emit({
    type: 'stage',
    stage: 'confirm',
    status: 'waiting',
    detail: matchCount > 0 && source && PICK_PROMPT[source] ? PICK_PROMPT[source] : 'Check the fields, edit any, then save',
  });
  await labelRun({ phase: 'waiting' });
}

async function createStep(kind: SupportedKind, fields: Record<string, unknown>, runId: string, simulateLostResponse: boolean) {
  'use step';
  const { attempt } = getStepMetadata();
  await emit({ type: 'stage', stage: 'confirm', status: 'done', detail: 'Confirmed' });
  await emit({ type: 'stage', stage: 'create', status: attempt > 1 ? 'retrying' : 'running', detail: attempt > 1 ? `Attempt ${attempt}` : undefined });

  const collections = await vaultry.listCollections();
  const collection = collections.find((c) => c.collectionTypeId === COLLECTION_TYPE[kind]);
  if (!collection) throw new FatalError(`The Vaultry demo tenant has no ${kind} collection`);

  const created = await vaultry.createItem({ collectionId: collection.id, ...toVaultryItem(kind, fields) }, runId);

  if (simulateLostResponse && attempt === 1) {
    // Vaultry has written the item; pretend its answer never arrived. The
    // retry sends the same Idempotency-Key and gets the same item back.
    throw new RetryableError('Simulated: the response from Vaultry was lost after it saved the item', { retryAfter: 2000 });
  }

  log.info('snap.saved', { kind, replayed: created.replayed, attempt });
  await emit({
    type: 'stage',
    stage: 'create',
    status: 'done',
    detail: created.replayed ? 'Already saved on the first try; Vaultry returned the same item' : 'Saved in Vaultry',
  });
  return { id: created.item.id, name: created.item.name, url: vaultryUrl(created.item.path), replayed: created.replayed };
}

async function photoStep(itemId: string, source: RunPhoto, doneDetail: string) {
  'use step';
  await emit({ type: 'stage', stage: 'photo', status: 'running' });
  const photo = await loadPhoto(source);
  const ext = source.contentType === 'image/png' ? 'png' : source.contentType === 'image/webp' ? 'webp' : 'jpg';
  await vaultry.attachPhoto(itemId, new Blob([photo.data], { type: source.contentType }), `snap.${ext}`);
  await emit({ type: 'stage', stage: 'photo', status: 'done', detail: doneDetail });
}
// Vaultry's photo route isn't idempotent: one retry only, so a lost
// response can add at most one duplicate photo.
photoStep.maxRetries = 1;

/** When Vaultry refused a later photo: say how many made it. The item is saved either way. */
async function photosSummaryStep(attached: number, total: number) {
  'use step';
  log.warn('snap.photos_refused', { attached, total });
  await emit({ type: 'stage', stage: 'photo', status: 'done', detail: `${attached} of ${total} photos attached; Vaultry refused the rest` });
}

/** The page's last word on a run that failed for good. Kept short: no stack, no internal detail beyond the message. */
async function reportFailure(stage: Stage, message: string) {
  'use step';
  const detail = message.length > 200 ? `${message.slice(0, 200)}...` : message;
  recordRun('failed');
  log.error('snap.run_failed', { stage, detail });
  await emit({ type: 'stage', stage, status: 'failed', detail });
  await emit({ type: 'done', outcome: 'failed', detail });
  await labelRun({ outcome: 'failed', failedAt: stage, phase: undefined });
  await getWritable().close();
}
reportFailure.maxRetries = 2;

/** The run's last events. `confirmNote` settles the confirm stage when the run ends there. */
async function finish(event: Extract<RunEvent, { type: 'done' }>, confirmNote?: string) {
  'use step';
  if (confirmNote) await emit({ type: 'stage', stage: 'confirm', status: 'skipped', detail: confirmNote });
  recordRun(event.outcome);
  log.info('snap.run_finished', { outcome: event.outcome, replayed: event.item?.replayed ?? null });
  await emit(event);
  await labelRun({ outcome: event.outcome, item: event.item?.url, phase: undefined });
  await getWritable().close();
}

/**
 * Plaintext labels for the history page (lib/run-labels.ts). Called from
 * steps, whose attribute writes commit immediately. Best effort: setAttributes
 * rejects an invalid write with FatalError, and a label must never fail the run.
 */
async function labelRun(labels: RunLabels) {
  try {
    await setAttributes(toAttributes(labels));
  } catch (error) {
    log.warn('snap.label_failed', { message: error instanceof Error ? error.message : 'unknown' });
  }
}
