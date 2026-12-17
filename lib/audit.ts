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
/**
 * Set by Vaultry's CloudFront edge function from the visitor's own address.
 * proxy.ts keeps it only on requests that carry Snap's origin secret and
 * removes it from every other request, so a visitor can't supply it.
 */
export const VIEWER_IP_HEADER = 'x-snap-viewer-ip';

/** An IPv4 or IPv6 address, nothing else, so a header can't inject text into a log line. */
const IP = /^[0-9A-Fa-f:.]{2,45}$/;

/**
 * The visitor's IP. Behind CloudFront, Vercel sees CloudFront as the client,
 * so x-forwarded-for starts with an edge address; the edge function's header
 * carries the real one. Elsewhere (previews, local), x-forwarded-for.
 */
export function clientIp(headers: Headers): string | null {
  const viewer = headers.get(VIEWER_IP_HEADER)?.trim();
  if (viewer && IP.test(viewer)) return viewer;
  const first = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first && IP.test(first) ? first : null;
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
