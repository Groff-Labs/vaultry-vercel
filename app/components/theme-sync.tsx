'use client';

import { useLayoutEffect } from 'react';
import { applyStoredTheme, THEME_STORAGE_KEY } from '@/lib/theme';

/**
 * Keeps <html> on the theme chosen in Vaultry after the inline script in the
 * layout has set it. Two cases need it: in development, Strict Mode's remount
 * resets <html> to the attributes React manages, and when the person changes
 * the theme in a Vaultry tab, the storage event lets this tab follow.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    applyStoredTheme();
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === THEME_STORAGE_KEY) applyStoredTheme();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return null;
}
