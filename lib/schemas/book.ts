import { z } from 'zod';

/**
 * What the model proposes for a book. Field names match Vaultry's book detail
 * fields; `name` is the item's own name and `inferred` is Snap's. When the
 * photo shows an ISBN, the enrich step asks Vaultry's ISBN lookup for the
 * catalog record.
 */
export const BookProposalSchema = z.object({
  name: z.string().describe('What a collector would call it, e.g. "The Great Gatsby, first edition"'),
  title: z.string().describe('The title as printed, e.g. "The Great Gatsby"'),
  author: z.string().nullable().describe('Author as printed, e.g. "F. Scott Fitzgerald"'),
  isbn: z
    .string()
    .nullable()
    .describe('ISBN-10 or ISBN-13 exactly as printed on the cover, barcode or copyright page. Null when none is visible; never invent one. Books before about 1970 have none.'),
  publisher: z.string().nullable().describe('Publisher, e.g. "Charles Scribner\'s Sons"'),
  year: z.number().int().nullable().describe('Year of this edition'),
  edition: z.string().nullable().describe('Edition statement, e.g. "First edition"'),
  printing: z.string().nullable().describe('Printing statement, e.g. "First printing"; null when not visible'),
  language: z.string().nullable(),
  binding: z.string().nullable().describe('Hardcover, Paperback, Leather or Cloth'),
  dustJacket: z.string().nullable().describe('"Present" when a dust jacket is visible; null for a bare binding or a title page'),
  isSigned: z.boolean().describe('True only if a signature is visible'),
  genre: z.string().nullable().describe('Broad genre, e.g. "Fiction", "Adventure", "Children\'s"'),
  isFirstEdition: z.boolean().describe('True only if the photo or well-established knowledge of this exact edition says first edition'),
  inferred: z
    .array(z.string())
    .describe('Names of the fields above that you filled from collecting knowledge rather than read in the photo'),
});

export type BookProposal = z.infer<typeof BookProposalSchema>;
