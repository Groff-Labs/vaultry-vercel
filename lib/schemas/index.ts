export * from './coin';
export * from './card';
export * from './comic';
export * from './book';
export * from './stamp';
export * from './bullion';

/** What the classify step decides; everything but `other` goes on. */
export const ITEM_KINDS = ['coin', 'trading_card', 'comic_book', 'book', 'stamp', 'bullion', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** The kinds Snap can catalog. */
export type SupportedKind = Exclude<ItemKind, 'other'>;
