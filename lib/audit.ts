/**
 * Small helpers for the sign-in audit trail (decision D28). Everyone shares
 * the demo login, so the trail records what tells visitors apart without
 * accounts: the time (on the log line), the IP address, a short browser
 * label and the optional name typed on the sign-in form. The form says so.
 * Nothing is stored beyond Vercel's log retention.
 */

/**
 * The visitor's IP address. Behind Vaultry's CloudFront the first entry of
 * x-forwarded-for is the viewer; later entries are proxies.
 */
export function clientIp(headers: Headers): string | null {
  const first = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first || null;
}

/** The viewer's country, only if an edge in front of Snap sends one. */
export function viewerCountry(headers: Headers): string | null {
  const country = headers.get('cloudfront-viewer-country') ?? headers.get('x-vercel-ip-country');
  return country && /^[A-Z]{2}$/.test(country) ? country : null;
}

const BROWSERS: [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
  [/curl\//, 'curl'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** "Chrome on macOS" from a user agent; enough to tell visitors apart, nothing more. */
export function browserLabel(userAgent: string | null): string {
  if (!userAgent) return 'unknown';
  const browser = BROWSERS.find(([re]) => re.test(userAgent))?.[1] ?? 'other browser';
  const system = SYSTEMS.find(([re]) => re.test(userAgent))?.[1];
  return system ? `${browser} on ${system}` : browser;
}
