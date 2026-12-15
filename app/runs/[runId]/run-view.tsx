'use client';

import Link from 'next/link';
import { withBase } from '@/lib/base-path';
import { useEffect, useMemo, useState } from 'react';
import { STAGES, type CardCandidate, type RunEvent, type Stage } from '@/lib/run-events';

type Event = RunEvent & { at: string };
type StageEvent = Extract<Event, { type: 'stage' }>;
type StageStatus = StageEvent['status'];
type ProposalEvent = Extract<Event, { type: 'proposal' }>;
type CostEvent = Extract<Event, { type: 'cost' }>;
type DoneEvent = Extract<Event, { type: 'done' }>;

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
  autograph: 'Autographed',
  memorabilia: 'Has a relic or patch',
};

/** Field groups, in display order. Fields not listed fall into the first group. */
const GROUPS: Record<'coin' | 'trading_card', Array<{ title: string; fields: string[] }>> = {
  coin: [
    { title: 'What it is', fields: ['name', 'denomination', 'year', 'mintMark', 'series', 'variety', 'countryOfOrigin', 'composition'] },
    { title: 'Condition', fields: ['grade', 'certificationService', 'certificationNumber'] },
  ],
  trading_card: [
    { title: 'What it is', fields: ['name', 'playerOrCharacter', 'setName', 'year', 'cardNumber', 'brand', 'sport', 'parallel'] },
    { title: 'Condition', fields: ['grade', 'gradingService', 'certificationNumber'] },
    { title: 'Features', fields: ['autograph', 'memorabilia'] },
  ],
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
          const res = await fetch(withBase(`/api/runs/${runId}/stream?startIndex=${seen}`), { cache: 'no-store' });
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

interface StageState {
  status: StageStatus;
  detail?: string;
  startedAt?: number;
  endedAt?: number;
}

/** What an unfinished stage became once the run ended without reaching it. */
const SETTLED: Record<DoneEvent['outcome'], { status: StageStatus; detail: string } | null> = {
  created: null,
  discarded: { status: 'skipped', detail: 'Discarded' },
  expired: { status: 'skipped', detail: 'No check within 24 hours' },
  not_supported: { status: 'skipped', detail: 'Not a coin or a trading card' },
  failed: { status: 'failed', detail: 'Stopped' },
};

function stageStates(events: Event[]): Map<Stage, StageState> {
  const states = new Map<Stage, StageState>();
  const done = events.find((e): e is DoneEvent => e.type === 'done');
  for (const e of events) {
    if (e.type !== 'stage') continue;
    const at = Date.parse(e.at);
    const prev = states.get(e.stage);
    const startedAt = prev?.startedAt ?? (e.status === 'running' || e.status === 'waiting' || e.status === 'retrying' ? at : undefined);
    const ended = e.status === 'done' || e.status === 'skipped' || e.status === 'failed';
    states.set(e.stage, { status: e.status, detail: e.detail, startedAt, endedAt: ended ? at : undefined });
  }
  // A run that ended leaves no stage spinning or waiting.
  const settled = done ? SETTLED[done.outcome] : null;
  if (settled) {
    for (const [stage, state] of states) {
      if (state.status === 'running' || state.status === 'waiting' || state.status === 'retrying') {
        states.set(stage, { ...state, status: settled.status, detail: done?.outcome === 'failed' && done.detail ? done.detail : settled.detail });
      }
    }
  }
  return states;
}

export function RunView({ runId, photo }: { runId: string; photo: string | null }) {
  const { events, connected } = useRunEvents(runId);

  const stages = useMemo(() => stageStates(events), [events]);
  const proposal = events.find((e): e is ProposalEvent => e.type === 'proposal');
  const candidates = events.find((e): e is Extract<Event, { type: 'candidates' }> => e.type === 'candidates');
  const cost = events.find((e): e is CostEvent => e.type === 'cost');
  const done = events.find((e): e is DoneEvent => e.type === 'done');
  const waiting = stages.get('confirm')?.status === 'waiting';

  // One sentence for screen readers each time a stage changes.
  const latestStage = [...events].reverse().find((e): e is StageEvent => e.type === 'stage');
  const announcement = done
    ? doneSentence(done)
    : latestStage
      ? `${STAGE_LABELS[latestStage.stage]}: ${latestStage.status}${latestStage.detail ? `. ${latestStage.detail}` : ''}`
      : 'Reading your photo';

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <aside className="space-y-6">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private, session-only image
          <img src={withBase(`/api/photo?pathname=${encodeURIComponent(photo)}`)} alt="The photo being read" className="w-full rounded-2xl border border-stone-200 dark:border-stone-800" />
        ) : null}
        <section aria-labelledby="progress-heading" className="space-y-3">
          <h2 id="progress-heading" className="text-sm font-semibold uppercase tracking-wide text-stone-600 dark:text-stone-400">
            Progress
          </h2>
          <ol className="space-y-3">
            {STAGES.map((s) => (
              <StageRow key={s} label={STAGE_LABELS[s]} state={stages.get(s)} />
            ))}
          </ol>
        </section>
        {!connected && !done ? <p className="text-xs text-stone-600 dark:text-stone-400">Reconnecting to the run...</p> : null}
        {cost ? <CostPanel cost={cost} /> : null}
        <p className="font-mono text-xs text-stone-500">Run {runId}</p>
      </aside>

      {/* Once the run ends, the result leads on small screens instead of sitting under the progress list. */}
      <section className={`space-y-6 ${done ? 'order-first md:order-none' : ''}`}>
        {done ? <DoneBanner done={done} /> : null}
        {proposal && waiting && !done ? <ConfirmForm runId={runId} proposal={proposal} candidates={candidates?.cards ?? []} /> : null}
        {!proposal && !done ? (
          <Panel>
            <p className="font-medium">Reading your photo</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">The proposed fields appear here in a few seconds.</p>
          </Panel>
        ) : null}
        {proposal && !waiting && !done ? (
          <Panel>
            <p className="font-medium">Saving to Vaultry</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Creating the item and attaching your photo.</p>
          </Panel>
        ) : null}
      </section>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">{children}</div>;
}

function StageIcon({ status }: { status?: StageStatus }) {
  const base = 'h-5 w-5 shrink-0';
  if (status === 'done')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-emerald-600 dark:text-emerald-400`} fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3a1 1 0 0 0-1.4-1.4L9 10.6 7.7 9.3a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z" clipRule="evenodd" />
      </svg>
    );
  if (status === 'failed')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-red-600 dark:text-red-400`} fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.7 7.3a1 1 0 0 0-1.4 1.4L8.6 10l-1.3 1.3a1 1 0 1 0 1.4 1.4L10 11.4l1.3 1.3a1 1 0 0 0 1.4-1.4L11.4 10l1.3-1.3a1 1 0 0 0-1.4-1.4L10 8.6 8.7 7.3Z" clipRule="evenodd" />
      </svg>
    );
  if (status === 'running' || status === 'retrying')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} animate-spin text-sky-600 dark:text-sky-400`} fill="none">
        <circle cx="10" cy="10" r="7" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
        <path d="M17 10a7 7 0 0 0-7-7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  if (status === 'waiting')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-amber-600 dark:text-amber-400`} fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="7" />
        <path d="M10 6.5V10l2.5 1.5" strokeLinecap="round" />
      </svg>
    );
  if (status === 'skipped')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-stone-400`} fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="7" />
        <path d="M7 10h6" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-stone-300 dark:text-stone-600`} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="10" cy="10" r="7" />
    </svg>
  );
}

const STATUS_WORDS: Partial<Record<StageStatus, string>> = {
  retrying: 'retrying',
  waiting: 'waiting for you',
  skipped: 'skipped',
  failed: 'failed',
};

function StageRow({ label, state }: { label: string; state?: StageState }) {
  const status = state?.status;
  const seconds = state?.startedAt !== undefined && state.endedAt !== undefined ? (state.endedAt - state.startedAt) / 1000 : null;
  return (
    <li className="flex gap-3">
      <StageIcon status={status} />
      <div className="min-w-0">
        <p className={`text-sm font-medium ${status ? '' : 'text-stone-500'}`}>
          {label}
          {status && STATUS_WORDS[status] ? (
            <span className="ml-2 text-xs font-normal text-stone-600 dark:text-stone-400">{STATUS_WORDS[status]}</span>
          ) : null}
          {seconds !== null && status === 'done' ? <span className="ml-2 text-xs font-normal tabular-nums text-stone-500">{seconds.toFixed(1)} s</span> : null}
        </p>
        {state?.detail ? <p className="text-xs text-stone-600 dark:text-stone-400">{state.detail}</p> : null}
      </div>
    </li>
  );
}

function CostPanel({ cost }: { cost: CostEvent }) {
  return (
    <section aria-labelledby="cost-heading" className="space-y-2 rounded-xl bg-stone-100 p-4 text-xs dark:bg-stone-900">
      <h2 id="cost-heading" className="font-medium text-stone-800 dark:text-stone-200">
        AI cost for this item: {cost.totalUsd > 0 ? `$${cost.totalUsd.toFixed(4)}` : 'pending'}
      </h2>
      <ul className="space-y-1 text-stone-600 dark:text-stone-400">
        {cost.calls.map((c) => (
          <li key={c.step}>
            <span className="font-medium">{c.step}</span>: {c.servedModel}
            {c.servedModel !== c.requestedModel ? ' (fallback model)' : ''}, {(c.ms / 1000).toFixed(1)} s,{' '}
            {c.costUsd != null ? `$${c.costUsd.toFixed(4)}` : 'cost pending'}
          </li>
        ))}
      </ul>
      <p className="text-stone-500">Measured by AI Gateway. Zero data retention, no training on your photo.</p>
    </section>
  );
}

function doneSentence(done: DoneEvent): string {
  switch (done.outcome) {
    case 'created':
      return `${done.item?.name ?? 'The item'} is saved in Vaultry.`;
    case 'not_supported':
      return "This photo doesn't look like a coin or a trading card, so nothing was saved. Snap handles those two for now.";
    case 'discarded':
      return 'Discarded. Nothing was saved to Vaultry.';
    case 'expired':
      return 'This run waited 24 hours for your check and stopped. Nothing was saved.';
    case 'failed':
      return 'Snap stopped before it could finish. Nothing was saved to Vaultry by this run.';
  }
}

function DoneBanner({ done }: { done: DoneEvent }) {
  if (done.outcome === 'created' && done.item) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-800 dark:bg-emerald-950">
        <div className="space-y-1">
          <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">Saved to Vaultry</p>
          <h1 className="text-2xl font-semibold tracking-tight">{done.item.name}</h1>
          <p className="text-sm text-stone-700 dark:text-stone-300">
            It&apos;s in the demo collection with your photo, added by Snap.
            {done.item.replayed ? ' The first save went through; the retry got the same item back instead of making a duplicate.' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={done.item.url}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            Open it in Vaultry<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Link href="/" className="rounded-lg px-4 py-2 text-sm font-medium text-stone-700 hover:bg-emerald-100 dark:text-stone-300 dark:hover:bg-emerald-900">
            Add another
          </Link>
        </div>
      </div>
    );
  }
  const failed = done.outcome === 'failed';
  return (
    <div
      role={failed ? 'alert' : undefined}
      className={`space-y-3 rounded-2xl border p-6 ${failed ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950' : 'border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900'}`}
    >
      {failed ? <p className="font-semibold text-red-800 dark:text-red-200">Something went wrong</p> : null}
      <p className={failed ? 'text-sm text-red-900 dark:text-red-100' : ''}>{doneSentence(done)}</p>
      {failed && done.detail ? <p className="break-words font-mono text-xs text-red-800 dark:text-red-200">{done.detail}</p> : null}
      <Link href="/" className="inline-block text-sm font-medium underline underline-offset-4">
        Try another photo
      </Link>
    </div>
  );
}

function ConfirmForm({ runId, proposal, candidates }: { runId: string; proposal: ProposalEvent; candidates: CardCandidate[] }) {
  const [values, setValues] = useState<Record<string, unknown>>(proposal.fields);
  const [cover, setCover] = useState<string | null>(null);
  const [sending, setSending] = useState<'save' | 'discard' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inferred = new Set(proposal.inferred);

  const groups = useMemo(() => {
    const defined = GROUPS[proposal.kind];
    const listed = new Set(defined.flatMap((g) => g.fields));
    const extra = Object.keys(values).filter((k) => !listed.has(k) && !HIDDEN_FIELDS.has(k));
    return defined.map((g, i) => ({ ...g, fields: [...g.fields.filter((f) => f in values), ...(i === 0 ? extra : [])] }));
  }, [proposal.kind, values]);

  async function send(confirmation: unknown, kind: 'save' | 'discard') {
    setSending(kind);
    setError(null);
    const res = await fetch(withBase(`/api/runs/${runId}/confirm`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: proposal.confirmToken, confirmation }),
    });
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not save. Try again.');
      setSending(null);
    }
  }

  function save() {
    const fields = { ...values, ...(proposal.kind === 'trading_card' ? { coverImageUrl: cover } : {}) };
    void send({ action: 'save', fields }, 'save');
  }

  function setField(key: string, raw: string, previous: unknown) {
    const trimmed = raw.trim();
    const next = trimmed === '' ? null : NUMBER_FIELDS.has(key) ? (/^\d{1,4}$/.test(trimmed) ? Number(trimmed) : previous) : raw;
    setValues((v) => ({ ...v, [key]: next }));
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Check the details</h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">Nothing is saved until you press Save. Edit any field that looks wrong.</p>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          <Badge /> means the AI filled it from collecting knowledge rather than reading it in the photo. Give those a second look.
        </p>
      </div>

      {candidates.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Matching cards from Vaultry&apos;s catalog lookup</legend>
          <p className="text-xs text-stone-600 dark:text-stone-400">Pick one to use its catalog image, or leave them all unselected.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {candidates.slice(0, 3).map((c) => {
              const selected = cover !== null && cover === c.imageUrl;
              return (
                <button
                  key={c.cardId}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCover(selected ? null : c.imageUrl)}
                  className={`rounded-xl border bg-white p-2 text-left text-xs dark:bg-stone-900 ${selected ? 'border-sky-600 ring-2 ring-sky-600' : 'border-stone-200 hover:border-stone-400 dark:border-stone-800'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- remote catalog image */}
                  {c.imageUrl ? <img src={c.imageUrl} alt="" className="mb-1 w-full rounded" /> : null}
                  <span className="font-medium">{c.name}</span>
                  <span className="block text-stone-600 dark:text-stone-400">{[c.setName, c.number, c.year].filter(Boolean).join(' · ')}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {groups.map((group) =>
        group.fields.length === 0 ? null : (
          <fieldset key={group.title} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
            <legend className="px-1 text-sm font-semibold">{group.title}</legend>
            {group.title === 'Condition' && proposal.kind === 'coin' ? (
              <p className="text-xs text-stone-600 dark:text-stone-400">A grade from a photo is an estimate. Confirm it against the coin or its slab.</p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {group.fields.map((key) => {
                const value = values[key];
                const id = `field-${key}`;
                if (BOOLEAN_FIELDS.has(key)) {
                  return (
                    <label key={key} htmlFor={id} className="flex items-center gap-2 text-sm">
                      <input id={id} type="checkbox" className="h-4 w-4" checked={value === true} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.checked }))} />
                      {FIELD_LABELS[key] ?? key}
                    </label>
                  );
                }
                return (
                  <div key={key} className={`space-y-1 text-sm ${key === 'name' ? 'sm:col-span-2' : ''}`}>
                    <label htmlFor={id} className="flex items-center gap-2 font-medium">
                      {FIELD_LABELS[key] ?? key}
                      {inferred.has(key) ? <Badge /> : null}
                    </label>
                    <input
                      id={id}
                      value={value == null ? '' : String(value)}
                      inputMode={NUMBER_FIELDS.has(key) ? 'numeric' : undefined}
                      placeholder="Unknown"
                      onChange={(e) => setField(key, e.target.value, value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 placeholder:text-stone-400 dark:border-stone-700 dark:bg-stone-950"
                    />
                  </div>
                );
              })}
            </div>
          </fieldset>
        ),
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-6 flex gap-3 border-t border-stone-200 bg-[var(--background)]/95 px-6 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 dark:border-stone-800">
        <button
          type="submit"
          disabled={sending !== null}
          className="flex-1 rounded-lg bg-stone-900 px-5 py-2.5 font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:flex-none dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300"
        >
          {sending === 'save' ? 'Saving...' : 'Save to Vaultry'}
        </button>
        <button
          type="button"
          disabled={sending !== null}
          onClick={() => void send({ action: 'discard' }, 'discard')}
          className="rounded-lg px-5 py-2.5 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 dark:text-stone-300 dark:hover:bg-stone-800"
        >
          {sending === 'discard' ? 'Discarding...' : 'Discard'}
        </button>
      </div>
    </form>
  );
}

function Badge() {
  return (
    <span className="inline-flex rounded align-middle bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950 dark:bg-amber-900/60 dark:text-amber-100">
      check
    </span>
  );
}
