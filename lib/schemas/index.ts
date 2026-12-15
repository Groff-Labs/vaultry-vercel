export * from './coin';
export * from './card';

/** What the classify step decides; only coins and trading cards go on. */
export const ITEM_KINDS = ['coin', 'trading_card', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
