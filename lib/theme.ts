/**
 * Snap follows the theme a person picked in Vaultry. Snap is served on
 * Vaultry's own origin at /snap, so it can read the same localStorage entry
 * Vaultry writes: `{"state":{"theme":"system"|"light"|"dark"|"high-contrast"}}`
 * under this key. Snap only reads it and never writes it, so Vaultry stays the
 * one place the choice is made. On a vercel.app preview the entry is absent and
 * the OS setting decides, through the media query in globals.css.
 */
export const THEME_STORAGE_KEY = 'vaultry-theme';

const THEME_CLASSES = ['light', 'dark', 'high-contrast'] as const;
type ThemeClass = (typeof THEME_CLASSES)[number];

function isThemeClass(value: unknown): value is ThemeClass {
  return typeof value === 'string' && (THEME_CLASSES as readonly string[]).includes(value);
}

/** Put the stored choice on <html> as a class; "system" or nothing stored means no class. */
export function applyStoredTheme(): void {
  let theme: unknown = null;
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    theme = stored ? (JSON.parse(stored) as { state?: { theme?: unknown } }).state?.theme : null;
  } catch {
    // Storage blocked or a malformed entry: fall back to the OS setting.
  }
  const root = document.documentElement;
  root.classList.remove(...THEME_CLASSES);
  if (isThemeClass(theme)) root.classList.add(theme);
}

/**
 * The same logic as applyStoredTheme, as a string for an inline <script> in
 * <head>. It runs while the HTML is parsed, before the first paint, so the page
 * never flashes the wrong theme (Next.js guide: preventing flash before
 * hydration). Kept as a literal rather than Function#toString, which the
 * compiler could rewrite, and fully static: nothing is interpolated into code
 * that becomes a script, so no value can ever change what it runs. The check
 * below keeps its storage key in step with THEME_STORAGE_KEY.
 */
export const THEME_SCRIPT =
  '(function(){try{var d=document.documentElement,t=null,s=localStorage.getItem("vaultry-theme");if(s){var p=JSON.parse(s);t=p&&p.state?p.state.theme:null}d.classList.remove("light","dark","high-contrast");if(t==="light"||t==="dark"||t==="high-contrast")d.classList.add(t)}catch(e){}})()';

if (!THEME_SCRIPT.includes(`localStorage.getItem("${THEME_STORAGE_KEY}")`)) {
  throw new Error('THEME_SCRIPT reads a different localStorage key than THEME_STORAGE_KEY');
}
