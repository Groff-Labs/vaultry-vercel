/**
 * Confirmed fields to the body of Vaultry's POST /intake/items. Nulls are
 * dropped (Vaultry treats a missing detail as unknown), and Snap-only fields
 * (`kind`) never leave.
 */
export function toVaultryItem(kind: 'coin' | 'trading_card', fields: Record<string, unknown>) {
  const { name, kind: _cardKind, ...rest } = fields as { name: string; kind?: string } & Record<string, unknown>;
  void _cardKind;
  const details = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  return {
    item: {
      name,
      description: kind === 'coin' ? 'Added by Snap from a photo of the coin.' : 'Added by Snap from a photo of the card.',
    },
    details,
  };
}
