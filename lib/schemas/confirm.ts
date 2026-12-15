import { z } from 'zod';
import { CardProposalSchema } from './card';
import { CoinProposalSchema } from './coin';

/** The fields a person confirms: the proposal minus Snap's own bookkeeping. */
export const ConfirmedCoinSchema = CoinProposalSchema.omit({ inferred: true }).strict();
export const ConfirmedCardSchema = CardProposalSchema.omit({ inferred: true })
  .extend({ coverImageUrl: z.url().nullable().optional() })
  .strict();

/**
 * What the confirm screen sends to resume the run. Checked by the hook
 * itself, so a malformed edit is refused before the workflow sees it. Shape
 * only: the route authorizes the caller first.
 */
export const ConfirmSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('discard') }),
  z.object({ action: z.literal('save'), fields: z.union([ConfirmedCoinSchema, ConfirmedCardSchema]) }),
]);
export type Confirmation = z.infer<typeof ConfirmSchema>;
