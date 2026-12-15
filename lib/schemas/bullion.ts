import { z } from 'zod';

/**
 * What the model proposes for a bar, round or ingot of precious metal.
 * Field names match Vaultry's bullion detail fields, except the weight: the
 * model reads the weight and unit exactly as marked, and Snap converts to
 * Vaultry's troy ounces in code (lib/vaultry-mapping.ts), never the model.
 *
 * Anything with a face value is a coin, including bullion coins such as a
 * Silver Eagle or a Maple Leaf (see the classify prompt), so `form` here is
 * a bar, round or ingot.
 */
export const BullionProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "PAMP Suisse 1 oz gold bar"'),
  metalType: z.enum(['Gold', 'Silver', 'Platinum', 'Palladium', 'Copper']),
  form: z.enum(['Bar', 'Round', 'Ingot']).describe('Bar: a stamped or poured rectangle. Round: a coin-shaped piece with no face value. Ingot: a large cast block.'),
  purity: z.string().nullable().describe('Fineness as stamped, e.g. ".999", ".9999", ".925"'),
  weight: z.number().positive().nullable().describe('The weight exactly as stamped, in its own unit, e.g. 500 for "500 grammes", 1 for "1 oz". Null when no weight is visible.'),
  weightUnit: z.enum(['oz', 'g', 'kg']).nullable().describe('The unit stamped with the weight: "oz" for troy ounces, "g" for grams, "kg" for kilograms'),
  mint: z.string().nullable().describe('Refiner or mint whose name or mark is stamped, e.g. "PAMP Suisse", "Johnson Matthey", "Valcambi"'),
  year: z.number().int().nullable().describe('Year, only if stamped'),
  assayer: z.string().nullable().describe('Assayer named on the bar or its assay card, if different from the mint'),
  assayNumber: z.string().nullable().describe('Serial or assay number exactly as stamped or printed on the assay card. Never guess one.'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from knowledge rather than read in the photo'),
});

export type BullionProposal = z.infer<typeof BullionProposalSchema>;
