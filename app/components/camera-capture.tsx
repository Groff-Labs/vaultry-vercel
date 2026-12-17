'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

/** True where the page may ask for a camera at all (a secure context with getUserMedia). */
export function canUseCamera(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
}

type Problem = 'denied' | 'none' | 'busy' | 'insecure' | 'other';

const PROBLEM_TEXT: Record<Problem, string> = {
  denied:
    'Camera access is blocked for this site. Allow the camera in your browser (the camera icon in the address bar, or the site settings), then try again. You can also choose a photo instead.',
  none: 'No camera was found on this device. Choose a photo instead.',
  busy: 'The camera is in use by another app or tab. Close it there, then try again.',
  insecure: 'The camera only works on a secure (https) page. Choose a photo instead.',
  other: 'The camera could not start. Try again, or choose a photo instead.',
};

function problemOf(error: unknown): Problem {
  if (typeof window !== 'undefined' && !window.isSecureContext) return 'insecure';
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'other';
}

type State =
  | { kind: 'starting' }
  | { kind: 'live' }
  | { kind: 'shot'; blob: Blob; url: string }
  | { kind: 'problem'; problem: Problem };

/**
 * Take a photo with the device camera, in a modal dialog: a live preview,
 * Take photo, Switch camera (when there is more than one), then Use photo or
 * Retake. The browser's own getUserMedia, no library. The camera is turned
 * off whenever it isn't needed: after a shot, on close, and when the page is
 * hidden or unmounted, so the camera light never stays on.
 */
export function CameraCapture({
  title,
  onCapture,
  onClose,
  onChooseFile,
}: {
  title: string;
  onCapture: (photo: Blob) => void;
  onClose: () => void;
  onChooseFile: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const takeRef = useRef<HTMLButtonElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const shotUrlRef = useRef<string | null>(null);
  // Bumped by every stop() and start(): a stream that arrives after the
  // dialog closed or the camera was switched again is stopped at once.
  const generationRef = useRef(0);
  // Opened only in the browser, after a click: decide up front whether a
  // camera can be asked for at all, so opening never sets state in an effect.
  const [state, setState] = useState<State>(() =>
    !window.isSecureContext ? { kind: 'problem', problem: 'insecure' } : canUseCamera() ? { kind: 'starting' } : { kind: 'problem', problem: 'none' },
  );
  const [cameras, setCameras] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const headingId = useId();
  const statusId = useId();

  const stop = useCallback(() => {
    generationRef.current += 1;
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const start = useCallback(
    async (deviceId?: string) => {
      stop();
      const generation = ++generationRef.current;
      if (!window.isSecureContext || !canUseCamera()) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
        });
        if (generation !== generationRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        // Device labels and the full list are only available after permission.
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (generation !== generationRef.current) return;
        setCameras(devices.filter((d) => d.kind === 'videoinput').map((d) => d.deviceId));
        setCurrent(stream.getVideoTracks()[0]?.getSettings().deviceId ?? null);
        setState({ kind: 'live' });
      } catch (error) {
        if (generation !== generationRef.current) return;
        stop();
        setState({ kind: 'problem', problem: problemOf(error) });
      }
    },
    [stop],
  );

  const forgetShot = useCallback(() => {
    if (shotUrlRef.current) URL.revokeObjectURL(shotUrlRef.current);
    shotUrlRef.current = null;
  }, []);

  // Open as a modal (focus stays inside, Escape closes) and start the camera.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Next frame: the dialog is painted before the browser's permission prompt.
    const frame = window.isSecureContext && canUseCamera() ? requestAnimationFrame(() => void start()) : 0;
    return () => {
      cancelAnimationFrame(frame);
      stop();
      forgetShot();
    };
  }, [start, stop, forgetShot]);

  // "Take photo" is disabled while the camera starts, so the dialog's
  // initial focus lands elsewhere: move it there once the camera is live.
  useEffect(() => {
    if (state.kind === 'live') takeRef.current?.focus();
  }, [state.kind]);

  // Next.js hides, rather than unmounts, a page the person navigates away
  // from (React Activity): turn the camera off as it hides, too.
  useLayoutEffect(() => () => stop(), [stop]);

  function close() {
    stop();
    forgetShot();
    dialogRef.current?.close();
    onClose();
  }

  function take() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setState({ kind: 'problem', problem: 'other' });
          return;
        }
        // The shot is in hand: turn the camera off while the person looks at it.
        stop();
        forgetShot();
        const url = URL.createObjectURL(blob);
        shotUrlRef.current = url;
        setState({ kind: 'shot', blob, url });
      },
      'image/jpeg',
      0.92,
    );
  }

  /** Turn the camera (back) on: Retake, Try again and Switch camera. */
  function restart(deviceId?: string) {
    setState({ kind: 'starting' });
    void start(deviceId);
  }

  function switchCamera() {
    if (cameras.length < 2) return;
    restart(cameras[(Math.max(0, cameras.indexOf(current ?? '')) + 1) % cameras.length]);
  }

  const status =
    state.kind === 'starting'
      ? 'Starting the camera. Your browser may ask for permission.'
      : state.kind === 'live'
        ? 'Camera ready. Point it at the item and take the photo.'
        : state.kind === 'shot'
          ? 'Photo taken. Use it, or retake.'
          : PROBLEM_TEXT[state.problem];

  const button = 'rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50';
  const secondary = `${button} border border-border bg-bg-primary text-text-primary hover:bg-bg-tertiary`;
  const primary = `${button} bg-primary text-white hover:bg-primary-hover`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      aria-describedby={statusId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(40rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-bg-primary p-0 text-text-primary shadow-xl backdrop:bg-black/60"
    >
      <div className="space-y-3 p-4">
        <h2 id={headingId} className="text-lg font-semibold">
          {title}
        </h2>
        {/* Hidden, not removed, when the camera can't start: the video element stays mounted for Try again. */}
        <div className={`relative overflow-hidden rounded-md bg-black ${state.kind === 'problem' ? 'hidden' : ''}`}>
          {/* The live preview stays mounted so its stream can be reattached on Retake. */}
          <video
            ref={videoRef}
            aria-label="Camera preview"
            playsInline
            muted
            className={`aspect-[4/3] w-full object-contain ${state.kind === 'live' || state.kind === 'starting' ? '' : 'hidden'}`}
          />
          {state.kind === 'shot' ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL of the photo just taken
            <img src={state.url} alt="The photo you just took" className="aspect-[4/3] w-full object-contain" />
          ) : null}
        </div>
        <p id={statusId} role={state.kind === 'problem' ? 'alert' : 'status'} className="text-sm text-text-secondary">
          {status}
        </p>
        <div className="flex flex-wrap gap-2">
          {state.kind === 'live' || state.kind === 'starting' ? (
            <>
              <button ref={takeRef} type="button" disabled={state.kind !== 'live'} onClick={take} className={primary}>
                Take photo
              </button>
              {cameras.length > 1 ? (
                <button type="button" disabled={state.kind !== 'live'} onClick={switchCamera} className={secondary}>
                  Switch camera
                </button>
              ) : null}
            </>
          ) : null}
          {state.kind === 'shot' ? (
            <>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  const blob = state.blob;
                  close();
                  onCapture(blob);
                }}
                className={primary}
              >
                Use photo
              </button>
              <button type="button" onClick={() => restart(current ?? undefined)} className={secondary}>
                Retake
              </button>
            </>
          ) : null}
          {state.kind === 'problem' ? (
            <>
              {state.problem === 'denied' || state.problem === 'busy' || state.problem === 'other' ? (
                <button type="button" autoFocus onClick={() => restart()} className={primary}>
                  Try again
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  close();
                  onChooseFile();
                }}
                className={secondary}
              >
                Choose a photo instead
              </button>
            </>
          ) : null}
          <button type="button" onClick={close} className="px-2 py-2 text-sm font-medium text-text-secondary underline underline-offset-4">
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
