import type { Metadata } from 'next';
import { Suspense } from 'react';
import { withBase } from '@/lib/base-path';

export const metadata: Metadata = { title: 'Sign in' };

async function ErrorNote({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return error ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">That username and password don&apos;t match. Check the demo login in the email.</p> : null;
}

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to the demo</h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">Use the shared demo login from the submission email.</p>
      </div>
      <form action={withBase('/api/login')} method="post" className="space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          <span>Username</span>
          <input name="username" autoComplete="username" required className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900" />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900" />
        </label>
        <Suspense fallback={null}>
          <ErrorNote searchParams={searchParams as Promise<{ error?: string }>} />
        </Suspense>
        <button className="w-full rounded-lg bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900">Sign in</button>
      </form>
    </div>
  );
}
