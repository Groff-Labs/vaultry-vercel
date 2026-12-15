import { z } from 'zod';

/**
 * What the model proposes for a postage stamp. Field names match Vaultry's
 * stamp detail fields; `name` is the item's own name and `inferred` is
 * Snap's. There is no catalog lookup for stamps, so a catalog number is
 * only ever the model's knowledge and is marked for a check.
 */
export const StampProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "1840 Penny Black" or "1918 24c Inverted Jenny"'),
  country: z.string().describe('Issuing country, e.g. "United Kingdom", "United States". If the stamp names none (the earliest British stamps), give the country collectors know and list this field in `inferred`.'),
  year: z.number().int().nullable().describe('Year of issue'),
  denomination: z.string().nullable().describe('Face value as printed, e.g. "1d", "24c", "3 pence"'),
  color: z.string().nullable().describe('Main ink color, e.g. "Black", "Carmine rose and blue"'),
  scottNumber: z
    .string()
    .nullable()
    .describe('Scott catalog number, e.g. "C3a", only when this issue is well established; list this field in `inferred`. Never invent one.'),
  perforation: z.string().nullable().describe('One of "Perforated", "Imperforate", "Part Perforated", "Coil" or "Booklet", from the edges in the photo'),
  printMethod: z.string().nullable().describe('One of "Engraved", "Lithography", "Offset", "Intaglio", "Photogravure" or "Typography", only when established for this issue'),
  watermark: z.string().nullable().describe('Watermark, only when established for this issue; it is rarely visible in a photo'),
  grade: z.string().nullable().describe('Your centering and condition estimate as a short grade, e.g. "Very Fine (VF 85)": at most 50 characters, the grade only, no notes on faults or margins. An estimate only: a person must confirm it.'),
  certificationService: z.string().nullable().describe('PSE, PF, APES or BPA, only from a certificate in the photo'),
  certificationNumber: z.string().nullable(),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from philatelic knowledge rather than read in the photo'),
});

export type StampProposal = z.infer<typeof StampProposalSchema>;
