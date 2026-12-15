/**
 * A PSA cert number from what the model read on a slab label, or null.
 * Only for a PSA slab, and only the shape Vaultry's PSA lookup accepts
 * (6 to 10 digits); PSA answers 404 for a number it doesn't know.
 */
export function plausiblePsaCert(gradingService: string | null | undefined, certificationNumber: string | null | undefined): string | null {
  if (!/\bpsa\b/i.test(gradingService ?? '')) return null;
  const digits = (certificationNumber ?? '').replace(/\D/g, '');
  return /^\d{6,10}$/.test(digits) ? digits : null;
}
