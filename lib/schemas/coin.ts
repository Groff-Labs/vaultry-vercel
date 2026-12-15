import { z } from 'zod';

/**
 * What the model proposes for a coin. Field names match Vaultry's coin detail
 * fields so the create call maps one to one; `name` is the item's own name and
 * `inferred` is Snap's, not Vaultry's.
 *
 * Every field the photo may not show is nullable: a null is an honest "can't
 * tell", which the confirm screen shows as empty instead of a guess.
 */
export const CoinProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "1878-CC Morgan Dollar"'),
  denomination: z.string().describe('Face value, e.g. "$1", "1 cent", "$2.50"'),
  year: z.number().int().nullable().describe('Year struck, as shown on the coin'),
  mintMark: z
    .string()
    .nullable()
    .describe('Mint mark letters exactly as struck, e.g. "CC", "D", "S". Null when none is visible.'),
  countryOfOrigin: z.string().nullable(),
  series: z.string().nullable().describe('Design series, e.g. "Morgan Dollar", "Lincoln Wheat Cent"'),
  composition: z.string().nullable().describe('Metal content, e.g. "90% silver, 10% copper"'),
  variety: z.string().nullable().describe('A recognized variety, only if clearly identifiable'),
  grade: z
    .string()
    .nullable()
    .describe('Your estimate on the Sheldon scale, e.g. "MS-63": at most 50 characters, the grade only, no notes. An estimate only: a person must confirm it.'),
  certificationService: z
    .string()
    .nullable()
    .describe('Grading service printed on a slab label (PCGS, NGC, ANACS, CAC). Null if the coin is not in a slab.'),
  certificationNumber: z.string().nullable().describe('Certification number on the slab label'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from numismatic knowledge rather than read in the photo'),
});

export type CoinProposal = z.infer<typeof CoinProposalSchema>;
