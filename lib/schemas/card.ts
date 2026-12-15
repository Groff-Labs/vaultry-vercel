import { z } from 'zod';

/**
 * What the model proposes for a trading card. Field names match Vaultry's
 * trading card detail fields; `name`, `kind` and `inferred` are Snap's own.
 * `kind` picks the enrich lookup: Vaultry's Scryfall integration for Magic,
 * Pokemon TCG for Pokemon, none for sports cards. A card in a PSA slab
 * gets PSA's own record for its cert number instead.
 */
export const CardProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "1909 T206 Willie Keeler"'),
  kind: z.enum(['sports', 'pokemon', 'magic', 'other']).describe('What sort of card this is'),
  playerOrCharacter: z
    .string()
    .describe('Full name of the player or character pictured. If the card prints only a surname, give the full name and list this field in `inferred`.'),
  sport: z.string().nullable().describe('Sport for sports cards, e.g. "Baseball"; null for game cards'),
  brand: z.string().nullable().describe('Maker or issuer, e.g. "Topps", "American Tobacco Company"'),
  setName: z.string().nullable().describe('Set or series, e.g. "T206 White Border"'),
  year: z.number().int().nullable(),
  cardNumber: z.string().nullable().describe('Card number as printed; null if none is printed'),
  parallel: z
    .string()
    .nullable()
    .describe('A modern parallel or refractor (e.g. "Gold Refractor /50"). Null for base cards and for vintage cards.'),
  grade: z.string().nullable().describe('Grade on a slab label, e.g. "9" or "MINT 9" (at most 50 characters); null for a raw card'),
  gradingService: z.string().nullable().describe('PSA, BGS, SGC or CGC on a slab label; null for a raw card'),
  certificationNumber: z.string().nullable().describe('Certification number printed on a grading slab label, exactly as printed; null for a raw card'),
  autograph: z.boolean().describe('True only if an autograph is visible on the card'),
  memorabilia: z.boolean().describe('True only if a patch or relic piece is visible'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from collecting knowledge rather than read in the photo'),
});

export type CardProposal = z.infer<typeof CardProposalSchema>;
