/**
 * Catalog records from Vaultry's lookups, turned into the fields a person
 * confirms. Pure functions: the confirm form uses them for "Use these
 * fields", and the workflow uses the VIN one to apply a decode before the
 * person sees the proposal.
 */
import type { BookRecord, PsaRecord, VinRecord } from '@/lib/run-events';

/** "MICKEY MANTLE" to "Mickey Mantle"; text that isn't all capitals is left alone. */
export function titleCase(s: string | null): string | null {
  if (!s || s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-/'(])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
}

function nonEmpty(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== undefined && v !== ''));
}

export function bookFields(r: BookRecord): Record<string, unknown> {
  return nonEmpty({ title: r.title, author: r.author, publisher: r.publisher, year: r.year, language: r.language, binding: r.binding });
}

const SPORTS = /^(BASEBALL|BASKETBALL|FOOTBALL|HOCKEY|SOCCER|BOXING|GOLF|TENNIS|RACING|WRESTLING) CARDS$/;

/** PSA's record for a slabbed card, in Vaultry's trading card fields. */
export function psaFields(r: PsaRecord): Record<string, unknown> {
  const sport = r.category?.match(SPORTS)?.[1] ?? null;
  const year = r.year && /^\d{4}/.test(r.year) ? Number(r.year.slice(0, 4)) : null;
  return nonEmpty({
    playerOrCharacter: titleCase(r.subject),
    year,
    setName: titleCase(r.brand),
    cardNumber: r.cardNumber,
    parallel: titleCase(r.variety),
    sport: titleCase(sport),
    grade: r.grade,
    gradingService: 'PSA',
    certificationNumber: r.certNumber,
  });
}

/** NHTSA's decode of a VIN, in Vaultry's vehicle fields. The decode wins over what the model read. */
export function vinFields(r: VinRecord): Record<string, unknown> {
  return nonEmpty({
    vin: r.vin,
    year: r.year,
    make: titleCase(r.make),
    model: r.model,
    engine: r.engine,
    bodyStyle: r.bodyStyle,
    drivetrain: r.drivetrain,
    transmission: r.transmission,
  });
}

/**
 * A proposal with a record's fields laid over it. Those fields came from the
 * record, not the model's knowledge, so they leave `inferred`.
 */
export function applyRecord<P extends { inferred: string[] }>(proposal: P, fields: Record<string, unknown>): P {
  return { ...proposal, ...fields, inferred: proposal.inferred.filter((k) => !(k in fields)) };
}
