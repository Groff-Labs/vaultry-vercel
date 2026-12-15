/**
 * Step 2 check: classify and extract a few sample photos, then look up what
 * each call cost in AI Gateway. Paid: about a cent per photo.
 *   pnpm tsx --env-file=.env.local scripts/try-extract.mts evals/photos/*.jpg
 */
import { readFile } from 'node:fs/promises';
import { gateway } from 'ai';
import { classifyPhoto, extractBook, extractCard, extractCoin, extractComic, type CallInfo } from '@/lib/ai/vision';

const EXTRACT = { coin: extractCoin, trading_card: extractCard, comic_book: extractComic, book: extractBook } as const;

async function cost(call: CallInfo): Promise<number | null> {
  if (!call.generationId) return null;
  // The Gateway records a generation a few seconds after the response, so
  // retry with backoff (about 10 s in all) before giving up.
  for (let i = 0; i < 6; i += 1) {
    try {
      return (await gateway.getGenerationInfo({ id: call.generationId })).totalCost;
    } catch {
      await new Promise((r) => setTimeout(r, 500 * 2 ** Math.min(i, 3)));
    }
  }
  return null;
}

for (const path of process.argv.slice(2)) {
  const photo = { data: new Uint8Array(await readFile(path)), mediaType: 'image/jpeg' };
  const classified = await classifyPhoto(photo, 'local-test');
  const extracted = classified.kind === 'other' ? null : await EXTRACT[classified.kind](photo, 'local-test');
  const calls = [classified.call, ...(extracted ? [extracted.call] : [])];
  const costs = await Promise.all(calls.map(cost));
  console.log(JSON.stringify({
    photo: path.split('/').pop(),
    kind: classified.kind,
    proposal: extracted?.proposal ?? null,
    calls: calls.map((c, i) => ({ ...c, costUsd: costs[i] })),
    totalUsd: costs.reduce<number>((a, c) => a + (c ?? 0), 0),
  }, null, 2));
}
