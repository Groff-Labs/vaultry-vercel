/**
 * Plaintext labels on each intake run, for the history page.
 *
 * On Vercel, Workflow encrypts a run's input, output and stream with a key
 * per run, so a run list can't read the item's name from them. Run
 * attributes are the documented exception: plaintext metadata meant for
 * listing and filtering runs. Snap writes only what the history page shows,
 * all of it demo data: the kind, the item's name, where the run is, how it
 * ended, the Vaultry link, the photo's Blob pathname, and who started it
 * (the optional name from the sign-in form and the sign-in's session id).
 * Nothing secret, and never the fields a person edited.
 */
export const RUN_LABEL = {
  kind: 'kind',
  name: 'name',
  /** "waiting" while the run waits for a person; removed when it ends. */
  phase: 'phase',
  outcome: 'outcome',
  /** The saved item's address in Vaultry. */
  item: 'item',
  failedAt: 'failedAt',
  photo: 'photo',
  /** The name typed at sign-in, or "reviewer" when none was given. */
  by: 'by',
  /** The sign-in's random session id, matching the `snap.login` log line. */
  session: 'session',
} as const;

const MAX_BYTES = 256;
const encoder = new TextEncoder();

/**
 * Attribute values are limited to 256 bytes of UTF-8. Cut a longer value on a
 * character boundary and mark the cut; URLs and pathnames fit as they are.
 */
export function short(value: string): string {
  if (encoder.encode(value).length <= MAX_BYTES) return value;
  let out = value;
  while (encoder.encode(`${out}...`).length > MAX_BYTES) out = Array.from(out).slice(0, -1).join('');
  return `${out}...`;
}

export type RunLabels = Partial<Record<keyof typeof RUN_LABEL, string | undefined>>;

/** Labels to attribute keys, each value cut to fit. */
export function toAttributes(labels: RunLabels): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(labels).map(([key, value]) => [RUN_LABEL[key as keyof typeof RUN_LABEL], value === undefined ? undefined : short(value)]),
  );
}
