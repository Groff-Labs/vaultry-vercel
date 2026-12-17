import type { Metadata } from 'next';
import { Suspense } from 'react';
import { withBase } from '@/lib/base-path';

export const metadata: Metadata = { title: 'Sign in' };

async function ErrorNote({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  const message =
    error === 'name'
      ? 'Use up to 40 letters, numbers, spaces, periods, apostrophes or hyphens for your name, or leave it empty.'
      : 'That username and password don\'t match. Check the demo login in the email.';
  return <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">{message}</p>;
}

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <div className="mx-auto max-w-sm space-y-6 rounded-lg border border-border bg-bg-secondary p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to the demo</h1>
        <p className="text-sm text-text-secondary">Use the shared demo login from the submission email.</p>
      </div>
      <form action={withBase('/api/login')} method="post" className="space-y-4">
        <label className="block space-y-1 text-sm font-medium text-text-primary">
          <span>Username</span>
          <input name="username" autoComplete="username" required className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
        </label>
        <label className="block space-y-1 text-sm font-medium text-text-primary">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
        </label>
        <label className="block space-y-1 text-sm font-medium text-text-primary">
          <span>Your name <span className="font-normal text-text-secondary">(optional)</span></span>
          <input name="name" autoComplete="name" maxLength={40} aria-describedby="name-help" className="w-full rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
          <span id="name-help" className="block text-xs font-normal text-text-secondary">Shown next to your runs in History so the team can tell reviewers apart.</span>
        </label>
        <Suspense fallback={null}>
          <ErrorNote searchParams={searchParams as Promise<{ error?: string }>} />
        </Suspense>
        <button className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50">Sign in</button>
        <p className="text-xs text-text-muted">Sign-ins are logged (time, IP address, browser) for this demo&apos;s audit trail.</p>
      </form>
    </div>
  );
}
