'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { STAGES, type CardCandidate, type RunEvent, type Stage } from '@/lib/run-events';

type Event = RunEvent & { at: string };
type StageStatus = Extract<RunEvent, { type: 'stage' }>['status'];

const STAGE_LABELS: Record<Stage, string> = {
  classify: 'Identify the item',
  extract: 'Read the details',
  enrich: 'Match a catalog card',
  confirm: 'Your check',
  create: 'Save to Vaultry',
  photo: 'Attach the photo',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  denomination: 'Denomination',
  year: 'Year',
  mintMark: 'Mint mark',
  countryOfOrigin: 'Country',
  series: 'Series',
  composition: 'Composition',
  variety: 'Variety',
  grade: 'Grade (estimate)',
  certificationService: 'Grading service',
  certificationNumber: 'Certification number',
  playerOrCharacter: 'Player or character',
  sport: 'Sport',
  brand: 'Brand',
  setName: 'Set',
  cardNumber: 'Card number',
  parallel: 'Parallel',
  gradingService: 'Grading service',
};
const NUMBER_FIELDS = new Set(['year']);
const BOOLEAN_FIELDS = new Set(['autograph', 'memorabilia']);
const HIDDEN_FIELDS = new Set(['kind']);

/** Follow the run's event stream, reconnecting from the last event after a drop. */
function useRunEvents(runId: string) {
  const [events, setEvents] = useState<Event[]>([]);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let seen = 0;
    async function follow() {
      while (!cancelled) {
        try {
          const res = await fetch(`/api/runs/${runId}/stream?startIndex=${seen}`, { cache: 'no-store' });
          if (!res.ok || !res.body) throw new Error(String(res.status));
          setConnected(true);
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buffer = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += value;
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            const fresh = lines.filter(Boolean).map((l) => JSON.parse(l) as Event);
            seen += fresh.length;
            if (fresh.length) setEvents((prev) => [...prev, ...fresh]);
            if (fresh.some((e) => e.type === 'done')) return;
          }
        } catch {
          setConnected(false);
        }
        // The stream ended without a final event (a function time limit or a
        // network drop): wait briefly and pick up where it left off.
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    void follow();
    return () => {
      cancelled = true;
    };
  }, [runId]);

  return { events, connected };
}

export function RunView({ runId, photo }: { runId: string; photo: string | null }) {
  const { events, connected } = useRunEvents(runId);

  const stages = useMemo(() => {
    const latest = new Map<Stage, { status: StageStatus; detail?: string }>();
    for (const e of events) if (e.type === 'stage') latest.set(e.stage, { status: e.status, detail: e.detail });
    return latest;
  }, [events]);
  const proposal = events.find((e): e is Extract<Event, { type: 'proposal' }> => e.type === 'proposal');
  const candidates = events.find((e): e is Extract<Event, { type: 'candidates' }> => e.type === 'candidates');
  const cost = events.find((e): e is Extract<Event, { type: 'cost' }> => e.type === 'cost');
  const done = events.find((e): e is Extract<Event, { type: 'done' }> => e.type === 'done');
  const waiting = stages.get('confirm')?.status === 'waiting';

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside className="space-y-6">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private, session-only image
          <img src={`/api/photo?pathname=${encodeURIComponent(photo)}`} alt="The photo being read" className="w-full rounded-2xl border border-stone-200 dark:border-stone-800" />
        ) : null}
        <ol className="space-y-3">
          {STAGES.map((s) => (
            <StageRow key={s} label={STAGE_LABELS[s]} state={stages.get(s)} />
          ))}
        </ol>
        {!connected && !done ? <p className="text-xs text-stone-500">Reconnecting to the run...</p> : null}
        {cost ? <CostPanel cost={cost} /> : null}
        <p className="font-mono text-xs text-stone-400">Run {runId}</p>
      </aside>

      <section className="space-y-6">
        {done ? <DoneBanner done={done} /> : null}
        {proposal && waiting && !done ? (
          <ConfirmForm runId={runId} proposal={proposal} candidates={candidates?.cards ?? []} />
        ) : null}
        {!proposal && !done ? (
          <div className="rounded-2xl border border-stone-200 p-6 text-stone-600 dark:border-stone-800 dark:text-stone-400">
            Reading your photo. The fields appear here in a few seconds.
          </div>
        ) : null}
        {proposal && !waiting && !done ? (
          <div className="rounded-2xl border border-stone-200 p-6 text-stone-600 dark:border-stone-800 dark:text-stone-400">Saving to Vaultry...</div>
        ) : null}
      </section>
    </div>
  );
}

function StageRow({ label, state }: { label: string; state?: { status: StageStatus; detail?: string } }) {
  const status = state?.status;
  const dot =
    status === 'done' ? 'bg-emerald-500'
    : status === 'running' || status === 'retrying' ? 'bg-sky-500 animate-pulse'
    : status === 'waiting' ? 'bg-amber-500 animate-pulse'
    : status === 'failed' ? 'bg-red-500'
    : status === 'skipped' ? 'bg-stone-300 dark:bg-stone-600'
    : 'bg-stone-200 dark:bg-stone-700';
  return (
    <li className="flex gap-3">
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} aria-hidden />
      <div>
        <p className={`text-sm font-medium ${status ? '' : 'text-stone-400'}`}>
          {label}
          {status === 'retrying' ? <span className="ml-2 text-xs font-normal text-sky-700 dark:text-sky-300">retrying</span> : null}
        </p>
        {state?.detail ? <p className="text-xs text-stone-500">{state.detail}</p> : null}
      </div>
    </li>
  );
}

function CostPanel({ cost }: { cost: Extract<Event, { type: 'cost' }> }) {
  return (
    <div className="space-y-2 rounded-xl bg-stone-100 p-4 text-xs dark:bg-stone-900">
      <p className="font-medium text-stone-700 dark:text-stone-300">
        AI cost for this item: {cost.totalUsd > 0 ? `$${cost.totalUsd.toFixed(4)}` : 'pending'}
      </p>
      <ul className="space-y-1 text-stone-500">
        {cost.calls.map((c) => (
          <li key={c.step}>
            {c.step}: {c.servedModel}
            {c.servedModel !== c.requestedModel ? ' (fallback)' : ''}, {(c.ms / 1000).toFixed(1)} s, {c.costUsd != null ? `$${c.costUsd.toFixed(4)}` : 'cost pending'}
          </li>
        ))}
      </ul>
      <p className="text-stone-400">Measured by AI Gateway. Zero data retention, no training on the photo.</p>
    </div>
  );
}

function DoneBanner({ done }: { done: Extract<Event, { type: 'done' }> }) {
  if (done.outcome === 'created' && done.item) {
    return (
      <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-800 dark:bg-emerald-950">
        <p className="text-lg font-semibold">Saved to Vaultry</p>
        <p className="text-sm">
          <strong>{done.item.name}</strong> is in the demo collection with your photo, attributed to Snap.
          {done.item.replayed ? ' The first save went through; the retry got the same item back instead of a duplicate.' : ''}
        </p>
        <a href={done.item.url} target="_blank" rel="noreferrer" className="inline-block rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">
          Open it in Vaultry
        </a>
        <p>
          <Link href="/" className="text-sm underline">Add another</Link>
        </p>
      </div>
    );
  }
  const text = {
    not_supported: 'This photo doesn\'t look like a coin or a trading card, so nothing was saved. Snap handles those two for now.',
    discarded: 'Discarded. Nothing was saved to Vaultry.',
    expired: 'This run waited 24 hours for a check and stopped. Nothing was saved.',
    created: 'Saved.',
  }[done.outcome];
  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 p-6 dark:border-stone-800">
      <p>{text}</p>
      <Link href="/" className="text-sm underline">Try another photo</Link>
    </div>
  );
}

function ConfirmForm({ runId, proposal, candidates }: { runId: string; proposal: Extract<Event, { type: 'proposal' }>; candidates: CardCandidate[] }) {
  const [values, setValues] = useState<Record<string, unknown>>(proposal.fields);
  const [cover, setCover] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inferred = new Set(proposal.inferred);

  async function send(confirmation: unknown) {
    setSending(true);
    setError(null);
    const res = await fetch(`/api/runs/${runId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: proposal.confirmToken, confirmation }),
    });
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not save');
      setSending(false);
    }
  }

  function save() {
    const fields = { ...values, ...(proposal.kind === 'trading_card' ? { coverImageUrl: cover } : {}) };
    void send({ action: 'save', fields });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Check the details</h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Fields marked <Badge /> come from collecting knowledge, not from the photo, so give them a second look. Nothing is saved until you
          press Save.
        </p>
      </div>

      {candidates.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Matching cards from Vaultry&apos;s catalog lookup</legend>
          <div className="grid grid-cols-3 gap-3">
            {candidates.slice(0, 3).map((c) => (
              <button
                key={c.cardId}
                type="button"
                onClick={() => setCover(cover === c.imageUrl ? null : c.imageUrl)}
                className={`rounded-xl border p-2 text-left text-xs ${cover === c.imageUrl ? 'border-sky-500 ring-2 ring-sky-500' : 'border-stone-200 dark:border-stone-800'}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- remote catalog image */}
                {c.imageUrl ? <img src={c.imageUrl} alt={c.name} className="mb-1 w-full rounded" /> : null}
                <span className="font-medium">{c.name}</span>
                <span className="block text-stone-500">{[c.setName, c.number, c.year].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {Object.entries(values)
          .filter(([k]) => !HIDDEN_FIELDS.has(k))
          .map(([key, value]) =>
            BOOLEAN_FIELDS.has(key) ? (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={value === true} onChange={(e) => setValues({ ...values, [key]: e.target.checked })} />
                {key === 'autograph' ? 'Autographed' : 'Has a relic or patch'}
              </label>
            ) : (
              <label key={key} className={`space-y-1 text-sm ${key === 'name' ? 'sm:col-span-2' : ''}`}>
                <span className="flex items-center gap-2 font-medium">
                  {FIELD_LABELS[key] ?? key}
                  {inferred.has(key) ? <Badge /> : null}
                </span>
                <input
                  value={value == null ? '' : String(value)}
                  inputMode={NUMBER_FIELDS.has(key) ? 'numeric' : undefined}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const next = raw === '' ? null : NUMBER_FIELDS.has(key) ? (Number.isInteger(Number(raw)) ? Number(raw) : value) : e.target.value;
                    setValues({ ...values, [key]: next });
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
                />
              </label>
            ),
          )}
      </div>

      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p> : null}

      <div className="flex gap-3">
        <button disabled={sending} onClick={save} className="rounded-lg bg-stone-900 px-5 py-2.5 font-medium text-white hover:bg-stone-700 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900">
          {sending ? 'Saving...' : 'Save to Vaultry'}
        </button>
        <button disabled={sending} onClick={() => void send({ action: 'discard' })} className="rounded-lg px-5 py-2.5 font-medium text-stone-600 hover:bg-stone-100 disabled:opacity-50 dark:text-stone-400 dark:hover:bg-stone-800">
          Discard
        </button>
      </div>
    </div>
  );
}

function Badge() {
  return <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">check</span>;
}
