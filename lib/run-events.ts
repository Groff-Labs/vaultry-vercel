import type { CallInfo } from '@/lib/ai/vision';

/** The stages the run page shows, in order. */
export const STAGES = ['classify', 'extract', 'enrich', 'confirm', 'create', 'photo'] as const;
export type Stage = (typeof STAGES)[number];

export type RunEvent =
  | { type: 'stage'; stage: Stage; status: 'running' | 'done' | 'skipped' | 'retrying' | 'failed' | 'waiting'; detail?: string }
  | { type: 'proposal'; kind: 'coin' | 'trading_card'; fields: Record<string, unknown>; inferred: string[]; confirmToken: string }
  | { type: 'candidates'; source: 'scryfall' | 'pokemon-tcg'; cards: CardCandidate[] }
  | { type: 'cost'; calls: Array<CallInfo & { step: string; costUsd: number | null }>; totalUsd: number }
  | { type: 'done'; outcome: 'created' | 'discarded' | 'not_supported' | 'expired' | 'failed'; item?: { id: string; name: string; url: string; replayed: boolean }; detail?: string };

export interface CardCandidate {
  cardId: string;
  name: string;
  setName: string | null;
  number: string | null;
  year: number | null;
  rarity: string | null;
  imageUrl: string | null;
}
