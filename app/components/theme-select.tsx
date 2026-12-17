'use client';

import { useId, useSyncExternalStore } from 'react';
import { readThemeChoice, THEME_CHANGE_EVENT, THEME_CHOICES, THEME_STORAGE_KEY, writeThemeChoice, type ThemeChoice } from '@/lib/theme';

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === THEME_STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  };
}

/**
 * The theme setting Snap shares with Vaultry (lib/theme.ts). A native select:
 * keyboard, screen readers and the phone's own picker work without extra
 * code. The server can't see localStorage, so it renders "System" and the
 * client switches to the stored choice after hydration, with no mismatch.
 */
export function ThemeSelect() {
  const id = useId();
  const choice = useSyncExternalStore(subscribe, readThemeChoice, () => 'system' as ThemeChoice);
  return (
    <div className="flex items-center">
      <label htmlFor={id} className="sr-only">
        Theme
      </label>
      <select
        id={id}
        value={choice}
        onChange={(e) => writeThemeChoice(e.target.value as ThemeChoice)}
        title="Theme, shared with Vaultry"
        className="w-[6.25rem] rounded-lg border border-border bg-bg-primary py-1.5 pl-2 pr-6 text-sm sm:w-auto sm:pl-2.5 sm:pr-7 font-medium text-text-primary transition-colors hover:bg-bg-tertiary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
      >
        {THEME_CHOICES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </div>
  );
}
