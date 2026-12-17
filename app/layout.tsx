import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ThemeSync } from './components/theme-sync';
import { THEME_SCRIPT } from '@/lib/theme';
import { ThemeSelect } from './components/theme-select';
import { SignOut } from './components/sign-out';
import './globals.css';

const REPO_URL = 'https://github.com/Groff-Labs/vaultry-vercel';
const WRITEUP_URL = 'https://github.com/Groff-Labs/vaultry-vercel/blob/main/docs/SUBMISSION.md';
/** Where "Back to Vaultry" goes. Snap is served at app.vaultry.app/snap, so this is the same site. */
const VAULTRY_URL = 'https://app.vaultry.app/';

export const metadata: Metadata = {
  title: { template: '%s | Snap for Vaultry', default: 'Snap for Vaultry' },
  description: 'Add a collectible to Vaultry from a photo: coins, cards, comics, books, stamps, bullion and vehicles.',
  robots: { index: false, follow: false },
};

/** Vaultry's brand blue in the browser chrome, as in Vaultry itself. */
export const viewport: Viewport = { themeColor: '#2563eb' };

function CameraGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    // The inline script adds the theme class before React hydrates, so React
    // is told to keep the class it finds on <html>.
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-bg-primary text-text-primary">
        <ThemeSync />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-bg-primary focus:px-3 focus:py-2 focus:text-sm"
        >
          Skip to content
        </a>
        <header className="border-b border-border bg-bg-secondary">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
            <Link href="/" aria-label="Vaultry Snap, home" className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
                <CameraGlyph />
              </span>
              <span className="hidden text-lg font-semibold text-text-primary sm:inline">Vaultry</span>
              <span className="hidden rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-link sm:inline">Snap</span>
            </Link>
            <nav aria-label="Snap" className="flex items-center gap-1 sm:gap-2">
              <ThemeSelect />
              <Link
                href="/runs"
                className="rounded-lg px-1.5 py-1.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary sm:px-2.5"
              >
                History
              </Link>
              <a
                href={VAULTRY_URL}
                className="rounded-lg border border-border bg-bg-primary px-2 py-1.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary sm:px-3"
              >
                <span className="hidden sm:inline">Back to </span>Vaultry
              </a>
              <Suspense fallback={null}>
                <SignOut />
              </Suspense>
            </nav>
          </div>
        </header>
        <div role="note" className="border-b border-sky-300 bg-sky-50 text-sm text-sky-900 dark:border-sky-700 dark:bg-sky-900/30 dark:text-sky-200">
          <p className="mx-auto max-w-5xl px-6 py-2.5">Demo: a made-up collection, with fields proposed by AI for you to check.</p>
        </div>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
          {children}
        </main>
        <footer className="border-t border-border bg-bg-secondary">
          <div className="mx-auto flex max-w-5xl flex-col gap-2 px-6 py-6 text-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between">
            <p>Built on Vercel: AI SDK, AI Gateway, Workflow and Blob. Items are saved in Vaultry, which stays on AWS.</p>
            <nav aria-label="Project links" className="flex gap-4">
              <a href={REPO_URL} className="underline underline-offset-4 hover:text-text-primary">
                Source code
              </a>
              <a href={WRITEUP_URL} className="underline underline-offset-4 hover:text-text-primary">
                Write-up
              </a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
