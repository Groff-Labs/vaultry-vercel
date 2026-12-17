'use client';

import { upload } from '@vercel/blob/client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { withBase } from '@/lib/base-path';
import { PHOTO_MAX_COUNT } from '@/lib/photos';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CameraCapture, canUseCamera } from './components/camera-capture';

/**
 * Public-domain or CC0 samples, grouped by kind. Each is one of the eval
 * photos (evals/photos, licenses in evals/photos/SOURCES.md) that Sonnet read
 * correctly, resized to 1280 px. Labels name the item the way the photo does,
 * without giving away fields the model has to read.
 */
const SAMPLE_GROUPS = [
  {
    kind: 'Coins',
    samples: [
      { file: 'coin-1878-cc-morgan-dollar.jpg', label: '1878-CC Morgan dollar' },
      { file: 'coin-1921-peace-dollar.jpg', label: '1921 Peace dollar' },
      { file: 'coin-1913-buffalo-nickel-type-1.jpg', label: '1913 Buffalo nickel' },
    ],
  },
  {
    kind: 'Trading cards',
    samples: [
      { file: 'card-t206-willie-keeler.jpg', label: 'T206 Willie Keeler card' },
      { file: 'card-t206-eddie-collins.jpg', label: 'T206 Eddie Collins card' },
      { file: 'card-t206-rube-waddell.jpg', label: 'T206 Rube Waddell card' },
    ],
  },
  {
    kind: 'Comic books',
    samples: [
      { file: 'comic-whiz-comics-2.jpg', label: 'Whiz Comics #2 (1940)' },
      { file: 'comic-planet-comics-1.jpg', label: 'Planet Comics #1 (1940)' },
      { file: 'comic-fight-comics-29.jpg', label: 'Fight Comics #29 (1943)' },
    ],
  },
  {
    kind: 'Books',
    samples: [
      { file: 'book-huckleberry-finn-1885.jpg', label: 'Huckleberry Finn (1885)' },
      { file: 'book-great-gatsby-1925.jpg', label: 'The Great Gatsby (1925)' },
    ],
  },
  {
    kind: 'Stamps',
    samples: [
      { file: 'stamp-1918-inverted-jenny.jpg', label: 'Inverted Jenny stamp (1918)' },
      { file: 'stamp-1840-penny-black.jpg', label: 'Penny Black stamp (1840)' },
      { file: 'stamp-1851-canada-3d-beaver.jpg', label: 'Canada beaver stamp (1851)' },
    ],
  },
  {
    kind: 'Bullion',
    samples: [
      { file: 'bullion-johnson-matthey-500g-silver.jpg', label: 'Johnson Matthey 500 g silver bar' },
      { file: 'bullion-goldas-1g-gold-card-front.jpg', label: 'Goldas 1 g gold bar in its card' },
    ],
  },
];

/** Whether this browser can open a camera; false during server rendering, so there's no mismatch. */
const noSubscribe = () => () => {};
function useCameraAvailable(): boolean {
  return useSyncExternalStore(noSubscribe, canUseCamera, () => false);
}

const slug = (kind: string) => kind.toLowerCase().replace(/\s+/g, '-');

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
  // Several photos of one item, gathered before the run starts. Null when the
  // person hasn't asked for more than one: then a single photo starts at once.
  const [tray, setTray] = useState<{ blob: Blob; url: string }[] | null>(null);
  const trayInput = useRef<HTMLInputElement>(null);
  const mainInput = useRef<HTMLInputElement>(null);
  // The in-page camera: for one photo (starts the run) or for the tray.
  const [camera, setCamera] = useState<'single' | 'tray' | null>(null);
  const cameraAvailable = useCameraAvailable();
  const busy = phase !== null;

  // With Cache Components, Next.js keeps this page mounted but hidden (React
  // Activity) when a run starts, so Back would show the last photo still
  // "Starting the run". Reset the transient upload state as the page hides,
  // as Next's "Preserving UI state" guide recommends; the failure-demo
  // choice is a setting, so it stays.
  useLayoutEffect(() => {
    return () => {
      setPhase(null);
      setError(null);
      setPreview((url) => {
        if (url) URL.revokeObjectURL(url);
        return null;
      });
      setTray((items) => {
        for (const item of items ?? []) URL.revokeObjectURL(item.url);
        return null;
      });
      // The camera dialog turns its own stream off as it hides; close it too.
      setCamera(null);
    };
  }, []);

  function check(source: Blob) {
    if (source.type && !ACCEPTED.includes(source.type) && !/heic|heif/i.test(source.type)) {
      throw new Error('Snap takes JPEG, PNG or WebP photos.');
    }
    if (source.size > MAX_SOURCE_BYTES) throw new Error('That photo is too large. Try one under 30 MB.');
  }

  /**
   * Prepare picked photos as they are added: checked and resized now, so the
   * preview shows the image Snap will upload (never the picked file itself),
   * a photo the browser can't open fails here rather than at Start, and Start
   * doesn't resize twice.
   */
  async function addToTray(picked: Blob[]) {
    setError(null);
    const current = tray ?? [];
    const room = Math.max(0, PHOTO_MAX_COUNT - current.length);
    if (picked.length > room) setError(`Up to ${PHOTO_MAX_COUNT} photos of one item. The extra ones were left out.`);
    try {
      const prepared: { blob: Blob; url: string }[] = [];
      for (const file of picked.slice(0, room)) {
        check(file);
        const blob = await resize(file);
        prepared.push({ blob, url: URL.createObjectURL(blob) });
      }
      setTray([...current, ...prepared]);
    } catch (e) {
      setError(friendly(e instanceof Error ? e.message : 'Something went wrong. Try again.'));
    }
  }

  function removeFromTray(index: number) {
    setTray((items) => {
      if (!items) return items;
      URL.revokeObjectURL(items[index].url);
      return items.filter((_, i) => i !== index);
    });
  }

  function closeTray() {
    setTray((items) => {
      for (const item of items ?? []) URL.revokeObjectURL(item.url);
      return null;
    });
  }

  /**
   * One photo (the drop zone or a sample) or several (the tray): resize,
   * upload, start one run. Tray photos arrive already resized (`prepared`).
   */
  async function begin(sources: Blob | Blob[], prepared = false) {
    const list = Array.isArray(sources) ? sources : [sources];
    const many = list.length > 1;
    setError(null);
    try {
      if (!prepared) list.forEach(check);
      const pathnames: string[] = [];
      for (const [i, source] of list.entries()) {
        const of = many ? ` ${i + 1} of ${list.length}` : '';
        setPhase({ label: many ? `Preparing photo${of}` : 'Preparing the photo' });
        const photo = prepared ? source : await resize(source);
        if (i === 0) setPreview(URL.createObjectURL(photo));
        setPhase({ label: `Uploading${of}`, percent: 0 });
        const blob = await upload('snap/photo.jpg', photo, {
          access: 'private',
          handleUploadUrl: withBase('/api/upload'),
          contentType: 'image/jpeg',
          onUploadProgress: ({ percentage }) => setPhase({ label: `Uploading${of}`, percent: Math.round(percentage) }),
        });
        pathnames.push(blob.pathname);
      }
      setPhase({ label: 'Starting the run' });
      const res = await fetch(withBase('/api/runs'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // One photo sends exactly what Snap always sent.
        body: JSON.stringify(many ? { pathnames, simulateLostResponse } : { pathname: pathnames[0], simulateLostResponse }),
      });
      const body = (await res.json().catch(() => ({}))) as { runId?: string; error?: string };
      if (!res.ok || !body.runId) throw new Error(body.error ?? 'Could not start. Try again.');
      router.push(`/runs/${body.runId}?${pathnames.map((p) => `photo=${encodeURIComponent(p)}`).join('&')}`);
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
          ref={mainInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          capture="environment"
          className="sr-only"
          disabled={busy}
          aria-label="Photo of the item to add"
          onChange={(e) => {
            const f = e.target.files?.[0];
            // Clear the input so choosing the same photo again still fires a change.
            e.target.value = '';
            if (f) void begin(f);
          }}
        />
      </label>

      {cameraAvailable && tray === null ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => setCamera('single')}
          className="flex items-center gap-2 rounded-lg border border-border bg-bg-primary px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary disabled:opacity-50"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          Use camera
        </button>
      ) : null}

      {tray === null ? (
        <p className="text-sm text-text-secondary">
          Want to show the back, a label or an ISBN too?{' '}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTray([]);
              trayInput.current?.click();
            }}
            className="font-medium text-link underline underline-offset-4 disabled:opacity-50"
          >
            Add up to {PHOTO_MAX_COUNT} photos of one item
          </button>
        </p>
      ) : (
        <section aria-labelledby="tray-heading" className="space-y-3 rounded-lg border border-border bg-bg-secondary p-4">
          <h3 id="tray-heading" className="text-sm font-semibold text-text-primary">
            Photos of one item ({tray.length} of {PHOTO_MAX_COUNT})
          </h3>
          {tray.length > 0 ? (
            <ul className="flex flex-wrap gap-3">
              {tray.map((item, i) => (
                <li key={item.url} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
                  <img src={item.url} alt={`Photo ${i + 1}${i === 0 ? ', the main photo' : ''}`} className="h-24 w-24 rounded-md border border-border bg-bg-primary object-cover" />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeFromTray(i)}
                    aria-label={`Remove photo ${i + 1}`}
                    className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-bg-primary text-sm text-text-primary shadow-sm hover:bg-bg-tertiary disabled:opacity-50"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-secondary">The first photo is the main one: the front, cover or label.</p>
          )}
          <div className="flex flex-wrap gap-3">
            {tray.length < PHOTO_MAX_COUNT ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => trayInput.current?.click()}
                className="rounded-lg border border-border bg-bg-primary px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary disabled:opacity-50"
              >
                {tray.length === 0 ? 'Choose photos' : 'Add another photo: the back, reverse, label or ISBN'}
              </button>
            ) : null}
            {cameraAvailable && tray.length < PHOTO_MAX_COUNT ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setCamera('tray')}
                className="rounded-lg border border-border bg-bg-primary px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary disabled:opacity-50"
              >
                Take a photo
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy || tray.length === 0}
              onClick={() => void begin(tray.map((item) => item.blob), true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
            >
              {tray.length > 1 ? `Start with ${tray.length} photos` : 'Start'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={closeTray}
              className="px-2 py-2 text-sm font-medium text-text-secondary underline underline-offset-4 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      {/* Always rendered, so the first "Add up to 4 photos" click can open it. */}
      <input
        ref={trayInput}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          void addToTray(files).finally(() => {
            e.target.value = '';
          });
        }}
      />

      {camera ? (
        <CameraCapture
          title={camera === 'single' ? 'Take a photo of the item' : `Photo ${(tray?.length ?? 0) + 1} of up to ${PHOTO_MAX_COUNT}`}
          onClose={() => setCamera(null)}
          onCapture={(photo) => {
            if (camera === 'tray') void addToTray([photo]);
            else void begin(photo);
          }}
          onChooseFile={() => (camera === 'tray' ? trayInput.current : mainInput.current)?.click()}
        />
      ) : null}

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
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {SAMPLE_GROUPS.map((group) => (
            <section key={group.kind} aria-labelledby={`samples-${slug(group.kind)}`} className="space-y-2">
              <h3 id={`samples-${slug(group.kind)}`} className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                {group.kind}
              </h3>
              <ul className="space-y-2">
                {group.samples.map((s) => (
                  <li key={s.file}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void pickSample(s.file)}
                      className="flex w-full items-center gap-3 rounded-lg border border-border bg-bg-secondary p-2 text-left text-sm text-text-primary transition-colors hover:bg-bg-tertiary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {/* Pre-made 160 px thumbnails, served as files: the image optimizer would
                          fetch the original itself, around CloudFront, and proxy.ts refuses that. */}
                      <Image unoptimized src={withBase(`/samples/thumbs/${s.file}`)} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-md bg-bg-primary object-contain" />
                      <span className="font-medium">{s.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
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
