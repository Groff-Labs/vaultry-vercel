import type { SupportedKind } from '@/lib/schemas';

/**
 * The longest text Vaultry accepts in each detail field, per kind, from its
 * detail schemas (values only). Snap's field names are Vaultry's, so a
 * confirmed field goes straight into `details`. Checking here means a
 * too-long value is fixed on the confirm screen; without it Vaultry answers
 * 400 at Save and the run fails after the person has already checked
 * everything. Keep in step with Vaultry when it changes a limit.
 */
export const FIELD_MAX: Record<SupportedKind, Record<string, number>> = {
  coin: {
    numismaticType: 50, denomination: 100, mintMark: 20, composition: 100, grade: 50, cameoType: 50,
    certificationService: 50, certificationNumber: 100, holderType: 100, series: 200, designer: 100,
    coinType: 200, strikeType: 50, toning: 500, pcgsNumber: 50, cacVerification: 50, catalogReference: 100,
    provenance: 500, variety: 200, countryOfOrigin: 100, edgeType: 50,
  },
  trading_card: {
    sport: 100, brand: 100, setName: 200, playerOrCharacter: 200, cardNumber: 50, parallel: 100, grade: 50,
    gradingService: 50, certificationNumber: 100, printRun: 50, coverImageUrl: 2048,
  },
  comic_book: {
    publisher: 100, series: 200, issueNumber: 50, variant: 100, era: 50, writer: 100, coverArtist: 100, grade: 50,
    gradingService: 50, certificationNumber: 100, keyIssueNotes: 500, printRun: 50, coverImageUrl: 2048,
  },
  book: {
    author: 200, title: 300, isbn: 20, publisher: 100, edition: 50, printing: 50, language: 50, binding: 50,
    dustJacket: 50, genre: 50,
  },
  stamp: {
    country: 100, denomination: 100, color: 50, grade: 50, certificationService: 50, certificationNumber: 100,
    perforation: 50, watermark: 100, printMethod: 50, scottNumber: 50,
  },
  bullion: { metalType: 50, purity: 20, weightUnit: 10, mint: 100, form: 50, assayer: 100, assayNumber: 100 },
  vehicle: {
    make: 100, model: 100, vin: 17, bodyStyle: 50, drivetrain: 50, transmission: 50, engine: 100,
    exteriorColor: 50, interiorColor: 50, titleStatus: 50, registrationState: 50,
  },
};

/** Vaultry's limit on an item's own name. */
export const NAME_MAX = 200;

export function maxLength(kind: SupportedKind, field: string): number | undefined {
  return field === 'name' ? NAME_MAX : FIELD_MAX[kind][field];
}

/** Fields whose text is longer than Vaultry accepts, with each field's limit. */
export function tooLong(kind: SupportedKind, fields: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [field, value] of Object.entries(fields)) {
    const max = maxLength(kind, field);
    if (max !== undefined && typeof value === 'string' && value.length > max) out[field] = max;
  }
  return out;
}
