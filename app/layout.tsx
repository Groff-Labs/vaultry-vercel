import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

// Filled in when the repo goes public (it starts private).
const REPO_URL = 'https://github.com/Groff-Labs/vaultry-vercel';
const WRITEUP_URL = 'https://github.com/Groff-Labs/vaultry-vercel/blob/main/docs/SUBMISSION.md';

export const metadata: Metadata = {
  title: { template: '%s | Snap for Vaultry', default: 'Snap for Vaultry' },
  description: 'Add a coin or a trading card to Vaultry from a photo.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm dark:focus:bg-stone-900">
          Skip to content
        </a>
        <header className="border-b border-stone-200 dark:border-stone-800">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              Snap <span className="font-normal text-stone-600 dark:text-stone-400">for Vaultry</span>
            </Link>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-950 dark:bg-amber-900/50 dark:text-amber-100">
              Demo: made-up collection, AI-proposed fields
            </span>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
          {children}
        </main>
        <footer className="border-t border-stone-200 dark:border-stone-800">
          <div className="mx-auto flex max-w-5xl flex-col gap-2 px-6 py-6 text-sm text-stone-600 sm:flex-row sm:items-center sm:justify-between dark:text-stone-400">
            <p>Built on Vercel: AI SDK, AI Gateway, Workflow and Blob. Items are saved in Vaultry, which stays on AWS.</p>
            <nav aria-label="Project links" className="flex gap-4">
              <a href={REPO_URL} className="underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-100">Source code</a>
              <a href={WRITEUP_URL} className="underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-100">Write-up</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
