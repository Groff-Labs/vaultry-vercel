import { z } from 'zod';
import { CardProposalSchema } from './card';
import { CoinProposalSchema } from './coin';
import { ComicProposalSchema } from './comic';
import { BookProposalSchema } from './book';
import { StampProposalSchema } from './stamp';
import { BullionProposalSchema } from './bullion';
import { VehicleProposalSchema } from './vehicle';

/** The fields a person confirms: the proposal minus Snap's own bookkeeping. */
export const ConfirmedCoinSchema = CoinProposalSchema.omit({ inferred: true }).strict();
export const ConfirmedCardSchema = CardProposalSchema.omit({ inferred: true })
  .extend({ coverImageUrl: z.url().nullable().optional() })
  .strict();
export const ConfirmedComicSchema = ComicProposalSchema.omit({ inferred: true })
  .extend({ coverImageUrl: z.url().nullable().optional() })
  .strict();
export const ConfirmedBookSchema = BookProposalSchema.omit({ inferred: true }).strict();
export const ConfirmedStampSchema = StampProposalSchema.omit({ inferred: true }).strict();
export const ConfirmedBullionSchema = BullionProposalSchema.omit({ inferred: true }).strict();
export const ConfirmedVehicleSchema = VehicleProposalSchema.omit({ inferred: true }).strict();

/**
 * What the confirm screen sends to resume the run. Checked by the hook
 * itself, so a malformed edit is refused before the workflow sees it. Shape
 * only: the route authorizes the caller first.
 */
export const ConfirmSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('discard') }),
  z.object({ action: z.literal('save'), fields: z.union([ConfirmedCoinSchema, ConfirmedCardSchema, ConfirmedComicSchema, ConfirmedBookSchema, ConfirmedStampSchema, ConfirmedBullionSchema, ConfirmedVehicleSchema]) }),
]);
export type Confirmation = z.infer<typeof ConfirmSchema>;
