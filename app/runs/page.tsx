import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { SessionGate } from '@/app/components/session-gate';
import { withBase } from '@/lib/base-path';
import { listRuns, type HistoryRun, type HistoryState } from '@/lib/history';

export const metadata: Metadata = { title: 'History' };

const KIND: Record<string, string> = {
  coin: 'Coin',
  trading_card: 'Trading card',
  comic_book: 'Comic book',
  book: 'Book',
  stamp: 'Stamp',
  bullion: 'Bullion',
  vehicle: 'Vehicle',
  other: 'Not supported',
};

/** Each state's words and colors. The words carry the meaning; color only repeats it. */
const STATE: Record<HistoryState, { label: string; className: string }> = {
  saved: { label: 'Saved', className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  waiting: { label: 'Waiting for a person', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  running: { label: 'Running', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300' },
  discarded: { label: 'Discarded', className: 'bg-bg-tertiary text-text-secondary' },
  expired: { label: 'Expired', className: 'bg-bg-tertiary text-text-secondary' },
  not_supported: { label: 'Not supported', className: 'bg-bg-tertiary text-text-secondary' },
  cancelled: { label: 'Cancelled', className: 'bg-bg-tertiary text-text-secondary' },
  finished: { label: 'Finished', className: 'bg-bg-tertiary text-text-secondary' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
};

function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function Row({ run, now }: { run: HistoryRun; now: number }) {
  const state = STATE[run.state];
  const title = run.name ?? (run.kind ? KIND[run.kind] ?? run.kind : 'Photo');
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-bg-secondary p-3">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md bg-bg-tertiary">
        {run.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private, session-only image
          <img src={withBase(`/api/photo?pathname=${encodeURIComponent(run.photo)}`)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-medium text-text-primary">{title}</p>
        <p className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <span className={`rounded px-1.5 py-0.5 font-semibold ${state.className}`}>{state.label}</span>
          {run.kind && run.name ? <span>{KIND[run.kind] ?? run.kind}</span> : null}
          <time dateTime={run.createdAt}>{ago(run.createdAt, now)}</time>
          {run.by ? <span>by {run.by}</span> : null}
        </p>
      </div>
      <div className="flex w-full justify-end gap-4 text-sm sm:w-auto sm:shrink-0">
        {run.itemUrl ? (
          <a href={run.itemUrl} className="font-medium text-link underline underline-offset-4">
            Open in Vaultry
          </a>
        ) : null}
        <Link href={`/runs/${run.runId}${run.photo ? `?photo=${encodeURIComponent(run.photo)}` : ''}`} className="font-medium text-link underline underline-offset-4">
          View run<span className="sr-only">: {title}</span>
        </Link>
      </div>
    </li>
  );
}

async function Runs({ searchParams }: { searchParams: PageProps<'/runs'>['searchParams'] }) {
  const { cursor } = await searchParams;
  let page;
  try {
    page = await listRuns(typeof cursor === 'string' ? cursor : undefined);
  } catch {
    return <p className="rounded-lg border border-border bg-bg-secondary p-6 text-sm text-text-secondary">The run history isn&apos;t available right now. Try again in a moment.</p>;
  }
  if (page.runs.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border border-border bg-bg-secondary p-6">
        <p className="text-text-primary">{cursor ? 'No older runs.' : 'No runs yet.'}</p>
        <Link href="/" className="inline-block text-sm font-medium text-link underline underline-offset-4">
          Add an item from a photo
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {page.runs.map((run) => (
          <Row key={run.runId} run={run} now={page.asOf} />
        ))}
      </ul>
      <nav aria-label="More runs" className="flex gap-4 text-sm">
        {cursor ? (
          <Link href="/runs" className="font-medium text-link underline underline-offset-4">
            Newest
          </Link>
        ) : null}
        {page.nextCursor ? (
          <Link href={`/runs?cursor=${encodeURIComponent(page.nextCursor)}`} className="font-medium text-link underline underline-offset-4">
            Older
          </Link>
        ) : null}
      </nav>
    </div>
  );
}

export default function HistoryPage({ searchParams }: PageProps<'/runs'>) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="text-sm text-text-secondary">Runs from everyone using this demo login, newest first.</p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-bg-tertiary" />}>
        <SessionGate>
          <Runs searchParams={searchParams} />
        </SessionGate>
      </Suspense>
    </div>
  );
}
