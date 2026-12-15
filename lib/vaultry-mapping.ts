import type { SupportedKind } from '@/lib/schemas';

/** Which Vaultry collection type each kind is saved into. */
export const COLLECTION_TYPE: Record<SupportedKind, string> = {
  coin: 'coins',
  trading_card: 'trading_cards',
  comic_book: 'comic_books',
  book: 'books',
  stamp: 'stamps',
};

const DESCRIPTION: Record<SupportedKind, string> = {
  coin: 'Added by Snap from a photo of the coin.',
  trading_card: 'Added by Snap from a photo of the card.',
  comic_book: 'Added by Snap from a photo of the comic.',
  book: 'Added by Snap from a photo of the book.',
  stamp: 'Added by Snap from a photo of the stamp.',
};

/**
 * Confirmed fields to the body of Vaultry's POST /intake/items. Nulls are
 * dropped (Vaultry treats a missing detail as unknown), and Snap-only fields
 * (a card's `kind`) never leave.
 */
export function toVaultryItem(kind: SupportedKind, fields: Record<string, unknown>) {
  const { name, kind: _cardKind, ...rest } = fields as { name: string; kind?: string } & Record<string, unknown>;
  void _cardKind;
  const details = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  return { item: { name, description: DESCRIPTION[kind] }, details };
}
