import { Suspense } from 'react';
import { HowItWorks } from './components/how-it-works';
import { SessionGate } from './components/session-gate';
import { Uploader } from './uploader';

export default function Home() {
  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Add an item from a photo</h1>
        <p className="max-w-2xl text-text-secondary">
          Photograph a coin, a trading card (raw or graded), a comic, a book, a stamp, a bullion bar or a vehicle&apos;s VIN plate. Snap proposes the catalog fields, you check and edit them, and only then is the item saved to the
          Vaultry demo collection, with your photo.
        </p>
      </div>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-bg-tertiary" aria-label="Loading" />}>
        <SessionGate>
          <Uploader />
        </SessionGate>
      </Suspense>
      <HowItWorks />
    </div>
  );
}
