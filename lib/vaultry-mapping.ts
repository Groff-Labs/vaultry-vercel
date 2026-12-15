import type { SupportedKind } from '@/lib/schemas';

/** Which Vaultry collection type each kind is saved into. */
export const COLLECTION_TYPE: Record<SupportedKind, string> = {
  coin: 'coins',
  trading_card: 'trading_cards',
  comic_book: 'comic_books',
  book: 'books',
  stamp: 'stamps',
  bullion: 'bullion',
  vehicle: 'vehicles',
};

const DESCRIPTION: Record<SupportedKind, string> = {
  coin: 'Added by Snap from a photo of the coin.',
  trading_card: 'Added by Snap from a photo of the card.',
  comic_book: 'Added by Snap from a photo of the comic.',
  book: 'Added by Snap from a photo of the book.',
  stamp: 'Added by Snap from a photo of the stamp.',
  bullion: 'Added by Snap from a photo of the bar or round.',
  vehicle: 'Added by Snap from a photo of the vehicle or its VIN.',
};

/**
 * Confirmed fields to the body of Vaultry's POST /intake/items. Nulls are
 * dropped (Vaultry treats a missing detail as unknown), and Snap-only fields
 * (a card's `kind`) never leave.
 */
export function toVaultryItem(kind: SupportedKind, fields: Record<string, unknown>) {
  const { name, kind: _cardKind, ...rest } = fields as { name: string; kind?: string } & Record<string, unknown>;
  void _cardKind;
  const shaped = kind === 'bullion' ? bullionWeight(rest) : rest;
  const details = Object.fromEntries(Object.entries(shaped).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  return { item: { name, description: DESCRIPTION[kind] }, details };
}

/** Grams in one troy ounce. */
const GRAMS_PER_TROY_OZ = 31.1034768;

/**
 * Vaultry stores bullion weight in troy ounces (`weightOz`) next to the unit
 * stamped on the piece (`weightUnit`). The model reads the weight as stamped;
 * the conversion happens here, in code, so a 500 g bar is saved as 16.0754 oz
 * with unit "g" and nobody depends on a model's arithmetic.
 */
export function bullionWeight(fields: Record<string, unknown>): Record<string, unknown> {
  const { weight, ...rest } = fields;
  const unit = rest.weightUnit;
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) return rest;
  const grams = unit === 'g' ? weight : unit === 'kg' ? weight * 1000 : null;
  const oz = grams === null ? weight : grams / GRAMS_PER_TROY_OZ;
  return { ...rest, weightOz: Math.round(oz * 10_000) / 10_000, weightUnit: unit ?? 'oz' };
}
