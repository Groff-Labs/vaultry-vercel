/**
 * Snap and Vaultry share one theme setting. Snap is served on Vaultry's own
 * origin at /snap, so both read and write the same localStorage entry, in the
 * shape Vaultry's store persists: `{"state":{"theme":"system"|"light"|"dark"|
 * "high-contrast"},"version":0}`. Snap's switcher changes only `state.theme`
 * and keeps every other field, so a choice made in either app shows in both:
 * Vaultry stays the source of truth for the format, and Snap is a second
 * place to make the choice. Vaultry reads the entry when it loads, so an open
 * Vaultry tab picks up a change from Snap on its next reload; Snap tabs follow
 * at once through the storage event. On a vercel.app preview the entry lives
 * on that origin instead, and with nothing stored the OS setting decides,
 * through the media query in globals.css.
 */
export const THEME_STORAGE_KEY = 'vaultry-theme';

const THEME_CLASSES = ['light', 'dark', 'high-contrast'] as const;
type ThemeClass = (typeof THEME_CLASSES)[number];

function isThemeClass(value: unknown): value is ThemeClass {
  return typeof value === 'string' && (THEME_CLASSES as readonly string[]).includes(value);
}

export type ThemeChoice = 'system' | ThemeClass;

/** The choices, in Vaultry's order and with its labels. */
export const THEME_CHOICES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'high-contrast', label: 'High contrast' },
];

/** Fired in this tab after Snap writes the setting (the storage event only reaches other tabs). */
export const THEME_CHANGE_EVENT = 'vaultry-theme-change';

function readStored(): unknown {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as { state?: { theme?: unknown } }).state?.theme : null;
  } catch {
    // Storage blocked or a malformed entry: fall back to the OS setting.
    return null;
  }
}

/** The stored choice; "system" when nothing usable is stored. */
export function readThemeChoice(): ThemeChoice {
  const theme = readStored();
  return isThemeClass(theme) ? theme : 'system';
}

/** Put a choice on <html> as a class; "system" means no class. */
function applyTheme(theme: unknown): void {
  const root = document.documentElement;
  root.classList.remove(...THEME_CLASSES);
  if (isThemeClass(theme)) root.classList.add(theme);
}

/** Put the stored choice on <html> as a class; "system" or nothing stored means no class. */
export function applyStoredTheme(): void {
  applyTheme(readStored());
}

/**
 * Save a choice into the shared entry. Read, change `state.theme` only, write
 * back: any other field Vaultry keeps there (its `version`, future settings)
 * is left exactly as it was. With no usable entry, write the shape Vaultry's
 * store writes itself. The class is applied either way, so the choice shows
 * even where storage is blocked.
 */
export function writeThemeChoice(choice: ThemeChoice): void {
  try {
    let entry: { state?: Record<string, unknown>; version?: unknown } = { state: {}, version: 0 };
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Not JSON: treat it as missing and write a fresh entry, as Vaultry's store would.
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) entry = parsed as typeof entry;
    }
    const state = entry.state && typeof entry.state === 'object' && !Array.isArray(entry.state) ? entry.state : {};
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ ...entry, state: { ...state, theme: choice }, version: entry.version ?? 0 }));
  } catch {
    // Storage blocked: still show the choice in this tab.
  }
  applyTheme(choice);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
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
