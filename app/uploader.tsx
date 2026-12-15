'use client';

import { upload } from '@vercel/blob/client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const SAMPLES = [
  { file: 'coin-1878-cc-morgan-dollar.jpg', label: '1878-CC Morgan dollar' },
  { file: 'coin-1909-lincoln-wheat-cent.jpg', label: '1909 Lincoln cent' },
  { file: 'card-t206-willie-keeler.jpg', label: 'T206 Willie Keeler card' },
];

const LONG_EDGE = 1600;

/**
 * Shrink to 1600 px on the long edge as a JPEG before upload: a phone photo
 * drops from several MB to about half a MB, which uploads faster and costs
 * fewer image tokens, with no loss the model can use.
 */
async function resize(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that image'))), 'image/jpeg', 0.85),
  );
}

export function Uploader() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [simulateLostResponse, setSimulateLostResponse] = useState(false);

  async function begin(source: Blob) {
    setError(null);
    try {
      setBusy('Preparing the photo');
      const photo = await resize(source);
      setPreview(URL.createObjectURL(photo));
      setBusy('Uploading');
      const blob = await upload('snap/photo.jpg', photo, { access: 'private', handleUploadUrl: '/api/upload', contentType: 'image/jpeg' });
      setBusy('Starting');
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathname: blob.pathname, simulateLostResponse }),
      });
      const body = (await res.json()) as { runId?: string; error?: string };
      if (!res.ok || !body.runId) throw new Error(body.error ?? 'Could not start');
      router.push(`/runs/${body.runId}?photo=${encodeURIComponent(blob.pathname)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setBusy(null);
    }
  }

  async function pickSample(file: string) {
    const res = await fetch(`/samples/${file}`);
    await begin(await res.blob());
  }

  return (
    <div className="space-y-6">
      <label
        className={`flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-stone-300 bg-white p-8 text-center transition hover:border-stone-500 dark:border-stone-700 dark:bg-stone-900 ${busy ? 'pointer-events-none opacity-70' : ''}`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimizable image
          <img src={preview} alt="Your photo" className="max-h-48 rounded-lg" />
        ) : (
          <span className="text-4xl" aria-hidden>📷</span>
        )}
        <span className="font-medium">{busy ? `${busy}...` : 'Take or choose a photo'}</span>
        <span className="text-sm text-stone-500">One coin or one card, front facing the camera. JPEG, PNG or WebP.</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          disabled={!!busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void begin(f);
          }}
        />
      </label>

      <div className="space-y-2">
        <p className="text-sm font-medium text-stone-600 dark:text-stone-400">No coin to hand? Try a public-domain sample:</p>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s.file}
              type="button"
              disabled={!!busy}
              onClick={() => void pickSample(s.file)}
              className="rounded-full border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm text-stone-600 dark:text-stone-400">
        <input type="checkbox" checked={simulateLostResponse} onChange={(e) => setSimulateLostResponse(e.target.checked)} className="mt-0.5" />
        <span>
          <span className="font-medium text-stone-800 dark:text-stone-200">Failure demo:</span> lose Vaultry&apos;s first reply after it saves the
          item. The run retries and Vaultry returns the same item, not a second one.
        </span>
      </label>

      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
    </div>
  );
}
