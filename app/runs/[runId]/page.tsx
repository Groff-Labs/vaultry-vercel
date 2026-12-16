import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SessionGate } from '@/app/components/session-gate';
import { RunView } from './run-view';

export const metadata: Metadata = { title: 'Your item' };

async function Run({ params, searchParams }: { params: PageProps<'/runs/[runId]'>['params']; searchParams: PageProps<'/runs/[runId]'>['searchParams'] }) {
  const { runId } = await params;
  const { photo } = await searchParams;
  // One `photo` per uploaded image, first one first.
  const photos = (Array.isArray(photo) ? photo : photo ? [photo] : []).slice(0, 4);
  return <RunView runId={runId} photos={photos} />;
}

export default function RunPage({ params, searchParams }: PageProps<'/runs/[runId]'>) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-bg-tertiary" />}>
      <SessionGate>
        <Run params={params} searchParams={searchParams} />
      </SessionGate>
    </Suspense>
  );
}
