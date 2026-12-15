/**
 * A VIN once spaces and dashes are gone, or null: 17 letters and digits
 * without I, O or Q (ISO 3779), the shape Vaultry's VIN lookup accepts.
 * NHTSA's decode is the real check.
 */
export function plausibleVin(raw: string | null | undefined): string | null {
  const vin = (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null;
}
