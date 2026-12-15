/**
 * One durable run per photo: classify, extract, enrich, wait for a person to
 * confirm, then create the item in Vaultry and attach the photo.
 *
 * Every side effect is a step, so the runtime records its result and a crash
 * or redeploy resumes from the last finished step instead of starting over
 * (no second paid model call, no second item). The model never writes to
 * Vaultry: it proposes fields, a person confirms or edits them, and only
 * then does code call Vaultry.
 */
import { gateway } from 'ai';
import { get } from '@vercel/blob';
import { FatalError, RetryableError, defineHook, getStepMetadata, getWorkflowMetadata, getWritable, sleep } from 'workflow';
import { classifyPhoto, extractCard, extractCoin, type CallInfo, type Photo } from '@/lib/ai/vision';
import { emit } from '@/lib/emit';
import { log } from '@/lib/log';
import { recordModelCall, recordModelCost, recordRun } from '@/lib/metrics';
import type { CardCandidate, RunEvent, Stage } from '@/lib/run-events';
import type { CardProposal, CoinProposal } from '@/lib/schemas';
import { ConfirmSchema } from '@/lib/schemas/confirm';
import { vaultry, vaultryUrl } from '@/lib/vaultry';
import { toVaultryItem } from '@/lib/vaultry-mapping';

export interface IntakeInput {
  /** Private Blob pathname of the uploaded photo. */
  photoPathname: string;
  contentType: string;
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

  const classified = await classifyStep(input);
  if (classified.kind === 'other') {
    await finish({ type: 'done', outcome: 'not_supported' });
    return { outcome: 'not_supported' as const };
  }
  const kind = classified.kind;

  at.stage = 'extract';
  const extracted = await extractStep(input, kind);
  at.stage = 'enrich';
  // Pricing and the card lookup don't depend on each other.
  const [candidates] = await Promise.all([
    enrichStep(kind, extracted.proposal),
    costStep([
      { step: 'classify', ...classified.call },
      { step: 'extract', ...extracted.call },
    ]),
  ]);

  at.stage = 'confirm';
  const token = await newConfirmToken();
  const hook = confirmHook.create({ token });
  await askForConfirmation(kind, extracted.proposal, token, candidates.length);

  const decision = await Promise.race([hook, sleep(CONFIRM_WINDOW).then(() => null)]);
  if (!decision) {
    await finish({ type: 'done', outcome: 'expired' }, 'No check within 24 hours');
    return { outcome: 'expired' as const };
  }
  if (decision.action === 'discard') {
    await finish({ type: 'done', outcome: 'discarded' }, 'Discarded');
    return { outcome: 'discarded' as const };
  }

  at.stage = 'create';
  const created = await createStep(kind, decision.fields, workflowRunId, input.simulateLostResponse === true);
  at.stage = 'photo';
  await photoStep(created.id, input.photoPathname, input.contentType);
  await finish({ type: 'done', outcome: 'created', item: created });
  return { outcome: 'created' as const, item: created };
}

// ---------------------------------------------------------------- steps

async function loadPhoto(pathname: string, contentType: string): Promise<Photo> {
  const result = await get(pathname, { access: 'private' });
  if (!result || result.statusCode !== 200) throw new FatalError(`Photo ${pathname} is not in Blob`);
  return { data: new Uint8Array(await new Response(result.stream).arrayBuffer()), mediaType: contentType };
}

async function classifyStep(input: IntakeInput) {
  'use step';
  await emit({ type: 'stage', stage: 'classify', status: 'running' });
  const { kind, call } = await classifyPhoto(await loadPhoto(input.photoPathname, input.contentType), input.tenant);
  recordModelCall('classify', call);
  log.info('snap.classified', { kind, model: call.servedModel, ms: call.ms });
  const label = kind === 'coin' ? 'A coin' : kind === 'trading_card' ? 'A trading card' : 'Not a coin or a trading card';
  await emit({ type: 'stage', stage: 'classify', status: 'done', detail: label });
  return { kind, call };
}

async function extractStep(input: IntakeInput, kind: 'coin' | 'trading_card') {
  'use step';
  const { attempt } = getStepMetadata();
  await emit({ type: 'stage', stage: 'extract', status: attempt > 1 ? 'retrying' : 'running' });
  const photo = await loadPhoto(input.photoPathname, input.contentType);
  const { proposal, call } = kind === 'coin' ? await extractCoin(photo, input.tenant) : await extractCard(photo, input.tenant);
  const fellBack = call.servedModel !== call.requestedModel;
  recordModelCall('extract', call);
  log.info('snap.extracted', { kind, model: call.servedModel, fallback: fellBack, ms: call.ms, attempt, inferredFields: proposal.inferred.length });
  await emit({
    type: 'stage',
    stage: 'extract',
    status: 'done',
    detail: fellBack ? `Read by the fallback model (${call.servedModel})` : `${Object.keys(proposal).length - 1} fields proposed`,
  });
  return { proposal: proposal as CoinProposal | CardProposal, call };
}

/** Card candidates from Vaultry's own Scryfall or Pokemon TCG lookup. Optional: a failure skips it. */
async function enrichStep(kind: 'coin' | 'trading_card', proposal: CoinProposal | CardProposal): Promise<CardCandidate[]> {
  'use step';
  const card = kind === 'trading_card' ? (proposal as CardProposal) : null;
  const source = card?.kind === 'magic' ? 'scryfall' : card?.kind === 'pokemon' ? 'pokemon-tcg' : null;
  if (!card || !source) {
    await emit({ type: 'stage', stage: 'enrich', status: 'skipped', detail: card ? 'No catalog lookup for sports cards' : 'No catalog lookup for coins' });
    return [];
  }
  await emit({ type: 'stage', stage: 'enrich', status: 'running' });
  try {
    const query = [card.playerOrCharacter, card.cardNumber].filter(Boolean).join(' ');
    const cards = await vaultry.searchCards(source, query);
    await emit({ type: 'candidates', source, cards });
    await emit({ type: 'stage', stage: 'enrich', status: 'done', detail: `${cards.length} matches from Vaultry's ${source === 'scryfall' ? 'Scryfall' : 'Pokemon TCG'} lookup` });
    return cards;
  } catch (err) {
    // Enrichment helps but isn't needed to save the item.
    log.warn('snap.enrich_skipped', { source, error: err instanceof Error ? err.name : 'unknown' });
    await emit({ type: 'stage', stage: 'enrich', status: 'skipped', detail: `Lookup unavailable: ${err instanceof Error ? err.message : 'error'}` });
    return [];
  }
}
enrichStep.maxRetries = 0;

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

async function askForConfirmation(kind: 'coin' | 'trading_card', proposal: CoinProposal | CardProposal, confirmToken: string, candidateCount: number) {
  'use step';
  const { inferred, ...fields } = proposal;
  await emit({ type: 'proposal', kind, fields, inferred, confirmToken });
  await emit({
    type: 'stage',
    stage: 'confirm',
    status: 'waiting',
    detail: candidateCount > 0 ? 'Check the fields and pick a matching card' : 'Check the fields, edit any, then save',
  });
}

async function createStep(kind: 'coin' | 'trading_card', fields: Record<string, unknown>, runId: string, simulateLostResponse: boolean) {
  'use step';
  const { attempt } = getStepMetadata();
  await emit({ type: 'stage', stage: 'confirm', status: 'done', detail: 'Confirmed' });
  await emit({ type: 'stage', stage: 'create', status: attempt > 1 ? 'retrying' : 'running', detail: attempt > 1 ? `Attempt ${attempt}` : undefined });

  const collections = await vaultry.listCollections();
  const collection = collections.find((c) => c.collectionTypeId === (kind === 'coin' ? 'coins' : 'trading_cards'));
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

async function photoStep(itemId: string, pathname: string, contentType: string) {
  'use step';
  await emit({ type: 'stage', stage: 'photo', status: 'running' });
  const photo = await loadPhoto(pathname, contentType);
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  await vaultry.attachPhoto(itemId, new Blob([photo.data], { type: contentType }), `snap.${ext}`);
  await emit({ type: 'stage', stage: 'photo', status: 'done', detail: 'Photo attached' });
}
// Vaultry's photo route isn't idempotent: one retry only, so a lost
// response can add at most one duplicate photo.
photoStep.maxRetries = 1;

/** The page's last word on a run that failed for good. Kept short: no stack, no internal detail beyond the message. */
async function reportFailure(stage: Stage, message: string) {
  'use step';
  const detail = message.length > 200 ? `${message.slice(0, 200)}...` : message;
  recordRun('failed');
  log.error('snap.run_failed', { stage, detail });
  await emit({ type: 'stage', stage, status: 'failed', detail });
  await emit({ type: 'done', outcome: 'failed', detail });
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
  await getWritable().close();
}
