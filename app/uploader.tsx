'use client';

import { upload } from '@vercel/blob/client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { withBase } from '@/lib/base-path';
import { useState } from 'react';

const SAMPLES = [
  { file: 'coin-1878-cc-morgan-dollar.jpg', label: '1878-CC Morgan dollar' },
  { file: 'card-t206-willie-keeler.jpg', label: 'T206 Willie Keeler card' },
  { file: 'comic-whiz-comics-2.jpg', label: 'Whiz Comics #2 (1940)' },
  { file: 'book-huckleberry-finn-1885.jpg', label: 'Huckleberry Finn (1885)' },
  { file: 'stamp-1918-inverted-jenny.jpg', label: 'Inverted Jenny stamp (1918)' },
  { file: 'bullion-johnson-matthey-500g-silver.jpg', label: 'Johnson Matthey 500 g silver bar' },
];

const LONG_EDGE = 1600;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
/** Before resizing; the resized upload is far smaller. */
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;

type Phase = { label: string; percent?: number };

/**
 * Shrink to 1600 px on the long edge as a JPEG before upload: a phone photo
 * drops from several MB to about half a MB, which uploads faster and costs
 * fewer image tokens, with no loss the model can use.
 */
async function resize(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This browser could not open that image. Try a JPEG or PNG (iPhone HEIC photos work in Safari).');
  }
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not prepare that image. Try another photo.'))), 'image/jpeg', 0.85),
  );
}

function friendly(message: string): string {
  if (/sign in/i.test(message)) return 'Your session ended. Sign in again to continue.';
  if (/content type|not allowed/i.test(message)) return 'Snap takes JPEG, PNG or WebP photos.';
  if (/too large|size/i.test(message)) return 'That photo is too large. Try one under 30 MB.';
  if (/photo not found/i.test(message)) return 'The upload did not finish. Try again.';
  return message;
}

export function Uploader() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [simulateLostResponse, setSimulateLostResponse] = useState(false);
  const busy = phase !== null;

  async function begin(source: Blob) {
    setError(null);
    try {
      if (source.type && !ACCEPTED.includes(source.type) && !/heic|heif/i.test(source.type)) {
        throw new Error('Snap takes JPEG, PNG or WebP photos.');
      }
      if (source.size > MAX_SOURCE_BYTES) throw new Error('That photo is too large. Try one under 30 MB.');
      setPhase({ label: 'Preparing the photo' });
      const photo = await resize(source);
      setPreview(URL.createObjectURL(photo));
      setPhase({ label: 'Uploading', percent: 0 });
      const blob = await upload('snap/photo.jpg', photo, {
        access: 'private',
        handleUploadUrl: withBase('/api/upload'),
        contentType: 'image/jpeg',
        onUploadProgress: ({ percentage }) => setPhase({ label: 'Uploading', percent: Math.round(percentage) }),
      });
      setPhase({ label: 'Starting the run' });
      const res = await fetch(withBase('/api/runs'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathname: blob.pathname, simulateLostResponse }),
      });
      const body = (await res.json().catch(() => ({}))) as { runId?: string; error?: string };
      if (!res.ok || !body.runId) throw new Error(body.error ?? 'Could not start. Try again.');
      router.push(`/runs/${body.runId}?photo=${encodeURIComponent(blob.pathname)}`);
    } catch (e) {
      setError(friendly(e instanceof Error ? e.message : 'Something went wrong. Try again.'));
      setPhase(null);
    }
  }

  async function pickSample(file: string) {
    const res = await fetch(withBase(`/samples/${file}`));
    await begin(await res.blob());
  }

  return (
    <div className="space-y-6">
      <label
        className={`flex min-h-72 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-border bg-bg-secondary p-8 text-center transition-colors focus-within:border-primary hover:border-primary ${busy ? 'pointer-events-none' : ''}`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimizable image
          <img src={preview} alt="Your photo" className="max-h-48 rounded-lg" />
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" className="h-10 w-10 text-link" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        )}
        <span className="text-lg font-medium">{phase ? `${phase.label}${phase.percent !== undefined ? ` ${phase.percent}%` : '...'}` : 'Take or choose a photo'}</span>
        {phase?.percent !== undefined ? (
          <span className="h-1.5 w-48 overflow-hidden rounded-full bg-bg-tertiary" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase.percent} aria-label="Upload progress">
            <span className="block h-full bg-primary transition-all" style={{ width: `${phase.percent}%` }} />
          </span>
        ) : (
          <span className="text-sm text-text-secondary">One item, its front, cover, label or VIN plate facing the camera. JPEG, PNG or WebP.</span>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          capture="environment"
          className="sr-only"
          disabled={busy}
          aria-label="Photo of the item to add"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void begin(f);
          }}
        />
      </label>

      <div aria-live="polite" className="sr-only">
        {phase ? `${phase.label}${phase.percent !== undefined ? ` ${phase.percent} percent` : ''}` : ''}
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <p className="text-sm font-medium text-text-secondary">Nothing to hand? Try a public-domain sample:</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLES.map((s) => (
            <button
              key={s.file}
              type="button"
              disabled={busy}
              onClick={() => void pickSample(s.file)}
              className="flex items-center gap-3 rounded-lg border border-border bg-bg-secondary p-2 text-left text-sm text-text-primary transition-colors hover:bg-bg-tertiary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {/* Pre-made 160 px thumbnails, served as files: the image optimizer would
                  fetch the original itself, around CloudFront, and proxy.ts refuses that. */}
              <Image unoptimized src={withBase(`/samples/thumbs/${s.file}`)} alt="" width={56} height={56} className="h-14 w-14 rounded-lg bg-bg-primary object-contain" />
              <span className="font-medium">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-border bg-bg-secondary p-4 text-sm text-text-secondary">
        <input type="checkbox" checked={simulateLostResponse} onChange={(e) => setSimulateLostResponse(e.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
        <span>
          <span className="font-medium text-text-primary">Failure demo:</span> lose Vaultry&apos;s first reply after it saves the item.
          The run retries and Vaultry returns the same item, not a second one.
        </span>
      </label>
    </div>
  );
}
