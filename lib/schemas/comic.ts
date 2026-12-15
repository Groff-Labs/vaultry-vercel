import { z } from 'zod';

/**
 * What the model proposes for a comic book. Field names match Vaultry's
 * comic book detail fields; `name` is the item's own name and `inferred` is
 * Snap's. The enrich step searches Vaultry's Comic Vine lookup with the
 * series, issue number and year.
 */
export const ComicProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "Whiz Comics #2"'),
  series: z.string().describe('The title of the series as printed in the masthead, e.g. "Whiz Comics"'),
  issueNumber: z
    .string()
    .nullable()
    .describe('Issue number as printed, without "#" or "No.", e.g. "29". If no number is printed, give the number collectors use and list this field in `inferred`.'),
  publisher: z.string().nullable().describe('Publisher, e.g. "Fawcett", "Fiction House", "Marvel", "DC"'),
  year: z.number().int().nullable().describe('Year on the cover date. If only a month is printed, give the year collectors know and list this field in `inferred`.'),
  variant: z.string().nullable().describe('A variant cover (e.g. "Newsstand", "1:25 incentive"). Null for a standard cover.'),
  era: z
    .string()
    .nullable()
    .describe('One of "Golden Age" (1938 to 1956), "Silver Age" (1956 to 1970), "Bronze Age" (1970 to 1985), "Copper Age" (1985 to 1992) or "Modern Age" (after 1992)'),
  writer: z.string().nullable().describe('Lead writer, only if printed on the cover or well established for this issue'),
  coverArtist: z.string().nullable().describe('Cover artist, only if signed on the cover or well established for this issue'),
  grade: z.string().nullable().describe('Grade on a slab label, e.g. "9.8" (at most 50 characters); null for a raw comic'),
  gradingService: z.string().nullable().describe('CGC, CBCS or PGX on a slab label; null for a raw comic'),
  certificationNumber: z.string().nullable(),
  isKeyIssue: z.boolean().describe('True for an issue collectors treat as a key: a first appearance, origin, number 1 or famous cover'),
  keyIssueNotes: z.string().nullable().describe('Why it is a key, e.g. "First appearance of Captain Marvel". Null when not a key.'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from collecting knowledge rather than read in the photo'),
});

export type ComicProposal = z.infer<typeof ComicProposalSchema>;
