/**
 * An ISBN-10 or ISBN-13 once spaces and dashes are gone, or null. Only the
 * shape is checked: Vaultry's lookup answers 404 for a number it can't find.
 */
export function plausibleIsbn(raw: string | null | undefined): string | null {
  const isbn = (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
  return /^\d{9}[\dX]$/.test(isbn) || /^\d{13}$/.test(isbn) ? isbn : null;
}
