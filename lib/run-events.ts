import type { CallInfo } from '@/lib/ai/vision';
import type { SupportedKind } from '@/lib/schemas';

/** The stages the run page shows, in order. */
export const STAGES = ['classify', 'extract', 'enrich', 'confirm', 'create', 'photo'] as const;
export type Stage = (typeof STAGES)[number];

export type RunEvent =
  | { type: 'stage'; stage: Stage; status: 'running' | 'done' | 'skipped' | 'retrying' | 'failed' | 'waiting'; detail?: string }
  | { type: 'proposal'; kind: SupportedKind; fields: Record<string, unknown>; inferred: string[]; confirmToken: string }
  | { type: 'candidates'; source: 'scryfall' | 'pokemon-tcg'; cards: CardCandidate[] }
  | { type: 'comic_candidates'; comics: ComicCandidate[] }
  | { type: 'book_record'; record: BookRecord }
  | { type: 'psa_record'; record: PsaRecord }
  | { type: 'vin_record'; record: VinRecord }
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

/** One Comic Vine issue from Vaultry's lookup. */
export interface ComicCandidate {
  issueId: string;
  seriesName: string | null;
  issueNumber: string | null;
  title: string | null;
  year: number | null;
  coverDate: string | null;
  publisher: string | null;
  imageUrl: string | null;
}

/** The catalog record Vaultry's ISBN lookup found (Open Library, then Google Books). */
export interface BookRecord {
  source: 'openlibrary' | 'googlebooks';
  title: string | null;
  author: string | null;
  year: number | null;
  language: string | null;
  pageCount: number | null;
  publisher: string | null;
  binding: string | null;
}

/** PSA's record for a slabbed card's cert number, through Vaultry's PSA lookup. */
export interface PsaRecord {
  certNumber: string;
  year: string | null;
  brand: string | null;
  category: string | null;
  cardNumber: string | null;
  subject: string | null;
  variety: string | null;
  grade: string | null;
  gradeDescription: string | null;
}

/** NHTSA's decode of a VIN, through Vaultry's VIN lookup. */
export interface VinRecord {
  vin: string;
  year: number | null;
  make: string | null;
  model: string | null;
  engine: string | null;
  bodyStyle: string | null;
  drivetrain: string | null;
  transmission: string | null;
  notes: string | null;
}
