'use client';

import Link from 'next/link';
import { withBase } from '@/lib/base-path';
import { useEffect, useMemo, useState } from 'react';
import { bookFields, psaFields, vinFields } from '@/lib/records';
import { STAGES, type RunEvent, type Stage } from '@/lib/run-events';
import type { SupportedKind } from '@/lib/schemas';
import { tooLong } from '@/lib/vaultry-limits';

type Event = RunEvent & { at: string };
type StageEvent = Extract<Event, { type: 'stage' }>;
type StageStatus = StageEvent['status'];
type ProposalEvent = Extract<Event, { type: 'proposal' }>;
type CostEvent = Extract<Event, { type: 'cost' }>;
type DoneEvent = Extract<Event, { type: 'done' }>;

const STAGE_LABELS: Record<Stage, string> = {
  classify: 'Identify the item',
  extract: 'Read the details',
  enrich: "Match Vaultry's catalog",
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
  issueNumber: 'Issue number',
  publisher: 'Publisher',
  variant: 'Variant cover',
  era: 'Era',
  writer: 'Writer',
  coverArtist: 'Cover artist',
  isKeyIssue: 'Key issue',
  keyIssueNotes: 'Why it is a key',
  title: 'Title',
  author: 'Author',
  isbn: 'ISBN',
  edition: 'Edition',
  printing: 'Printing',
  language: 'Language',
  binding: 'Binding',
  dustJacket: 'Dust jacket',
  isSigned: 'Signed',
  genre: 'Genre',
  isFirstEdition: 'First edition',
  country: 'Country',
  color: 'Color',
  scottNumber: 'Scott number',
  perforation: 'Perforation',
  printMethod: 'Print method',
  watermark: 'Watermark',
  metalType: 'Metal',
  form: 'Form',
  purity: 'Fineness',
  weight: 'Weight',
  weightUnit: 'Unit (oz, g or kg)',
  mint: 'Refiner or mint',
  assayer: 'Assayer',
  assayNumber: 'Serial or assay number',
  vin: 'VIN',
  make: 'Make',
  model: 'Model',
  bodyStyle: 'Body style',
  engine: 'Engine',
  drivetrain: 'Drivetrain',
  transmission: 'Transmission',
  exteriorColor: 'Exterior color',
  mileage: 'Mileage',
};

/** Field groups, in display order. Fields not listed fall into the first group. */
const GROUPS: Record<SupportedKind, Array<{ title: string; fields: string[] }>> = {
  coin: [
    { title: 'What it is', fields: ['name', 'denomination', 'year', 'mintMark', 'series', 'variety', 'countryOfOrigin', 'composition'] },
    { title: 'Condition', fields: ['grade', 'certificationService', 'certificationNumber'] },
  ],
  trading_card: [
    { title: 'What it is', fields: ['name', 'playerOrCharacter', 'setName', 'year', 'cardNumber', 'brand', 'sport', 'parallel'] },
    { title: 'Condition', fields: ['grade', 'gradingService', 'certificationNumber'] },
    { title: 'Features', fields: ['autograph', 'memorabilia'] },
  ],
  comic_book: [
    { title: 'What it is', fields: ['name', 'series', 'issueNumber', 'publisher', 'year', 'era', 'variant', 'writer', 'coverArtist'] },
    { title: 'Condition', fields: ['grade', 'gradingService', 'certificationNumber'] },
    { title: 'Key issue', fields: ['isKeyIssue', 'keyIssueNotes'] },
  ],
  book: [
    { title: 'What it is', fields: ['name', 'title', 'author', 'publisher', 'year', 'isbn', 'edition', 'printing', 'binding', 'language', 'genre'] },
    { title: 'Features', fields: ['isFirstEdition', 'dustJacket', 'isSigned'] },
  ],
  stamp: [
    { title: 'What it is', fields: ['name', 'country', 'year', 'denomination', 'color', 'scottNumber'] },
    { title: 'Production', fields: ['perforation', 'printMethod', 'watermark'] },
    { title: 'Condition', fields: ['grade', 'certificationService', 'certificationNumber'] },
  ],
  bullion: [
    { title: 'What it is', fields: ['name', 'metalType', 'form', 'weight', 'weightUnit', 'purity', 'mint', 'year'] },
    { title: 'Provenance', fields: ['assayer', 'assayNumber'] },
  ],
  vehicle: [
    { title: 'What it is', fields: ['name', 'year', 'make', 'model', 'vin', 'bodyStyle'] },
    { title: 'Mechanical', fields: ['engine', 'drivetrain', 'transmission'] },
    { title: 'Details', fields: ['exteriorColor', 'mileage'] },
  ],
};
/** Numeric fields and what a person may type into each. Kept as text while typing, parsed on save. */
const NUMBER_FIELDS: Record<string, RegExp> = { year: /^\d{1,4}$/, weight: /^\d{1,6}(\.\d{1,4})?$/, mileage: /^\d{1,7}$/ };
const BOOLEAN_FIELDS = new Set(['autograph', 'memorabilia', 'isKeyIssue', 'isSigned', 'isFirstEdition']);
/** Kinds whose catalog match can supply a cover image. */
const COVER_KINDS = new Set<SupportedKind>(['trading_card', 'comic_book']);

/** A catalog match the person can pick, whatever lookup it came from. */
interface Pick {
  id: string;
  name: string;
  detail: string;
  imageUrl: string | null;
}
const HIDDEN_FIELDS = new Set(['kind']);

/** A catalog record from one of Vaultry's lookups, as the confirm form shows it. */
interface CatalogRecord {
  heading: string;
  fields: Record<string, unknown>;
  note: string;
  /** True when the run already applied it (a VIN decode); no button then. */
  applied: boolean;
}

function catalogRecord(events: Event[]): CatalogRecord | null {
  for (const e of events) {
    if (e.type === 'book_record') {
      return {
        heading: "Vaultry's ISBN lookup found this record",
        fields: bookFields(e.record),
        note: `From ${e.record.source === 'openlibrary' ? 'Open Library' : 'Google Books'}. Edit anything after.`,
        applied: false,
      };
    }
    if (e.type === 'vin_record') {
      return {
        heading: `NHTSA's decode of VIN ${e.record.vin}`,
        fields: vinFields(e.record),
        note: `Already applied to the fields below: the decode is the source of truth for what it returns. Edit anything after.${e.record.notes ? ` NHTSA notes: ${e.record.notes}` : ''}`,
        applied: true,
      };
    }
    if (e.type === 'psa_record') {
      return {
        heading: `PSA's record for cert ${e.record.certNumber}`,
        fields: psaFields(e.record),
        note: "From PSA, through Vaultry's PSA lookup. Edit anything after.",
        applied: false,
      };
    }
  }
  return null;
}
/** What Snap catalogs, for the "not supported" sentence. */
const SUPPORTED_LIST = 'coins, trading cards, comics, books, stamps, bullion and vehicles';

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
  not_supported: { status: 'skipped', detail: 'Not something Snap catalogs yet' },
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

export function RunView({ runId, photos }: { runId: string; photos: string[] }) {
  const [photo, ...morePhotos] = photos;
  const { events, connected } = useRunEvents(runId);

  const stages = useMemo(() => stageStates(events), [events]);
  const proposal = events.find((e): e is ProposalEvent => e.type === 'proposal');
  const cards = events.find((e): e is Extract<Event, { type: 'candidates' }> => e.type === 'candidates');
  const comics = events.find((e): e is Extract<Event, { type: 'comic_candidates' }> => e.type === 'comic_candidates');
  const record = catalogRecord(events);
  const picks: Pick[] = cards
    ? cards.cards.map((c) => ({ id: c.cardId, name: c.name, detail: [c.setName, c.number, c.year].filter(Boolean).join(' · '), imageUrl: c.imageUrl }))
    : comics
      ? comics.comics.map((c) => ({
          id: c.issueId,
          name: [c.seriesName, c.issueNumber ? `#${c.issueNumber}` : null].filter(Boolean).join(' ') || (c.title ?? 'Issue'),
          detail: [c.publisher, c.coverDate ?? c.year, c.title].filter(Boolean).join(' · '),
          imageUrl: c.imageUrl,
        }))
      : [];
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
          <img src={withBase(`/api/photo?pathname=${encodeURIComponent(photo)}`)} alt="The photo being read" className="w-full rounded-lg border border-border" />
        ) : null}
        {morePhotos.length > 0 ? (
          <ul className="flex gap-2" aria-label="More photos of this item">
            {morePhotos.map((p, i) => (
              <li key={p} className="h-20 w-20 overflow-hidden rounded-md border border-border bg-bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private, session-only image */}
                <img src={withBase(`/api/photo?pathname=${encodeURIComponent(p)}`)} alt={`Photo ${i + 2} of ${photos.length}`} className="h-full w-full object-cover" />
              </li>
            ))}
          </ul>
        ) : null}
        <section aria-labelledby="progress-heading" className="space-y-3">
          <h2 id="progress-heading" className="text-sm font-semibold uppercase tracking-wide text-text-secondary">
            Progress
          </h2>
          <ol className="space-y-3">
            {STAGES.map((s) => (
              <StageRow key={s} label={STAGE_LABELS[s]} state={stages.get(s)} />
            ))}
          </ol>
        </section>
        {!connected && !done ? <p className="text-xs text-text-secondary">Reconnecting to the run...</p> : null}
        {cost ? <CostPanel cost={cost} /> : null}
        <p className="font-mono text-xs text-text-muted">Run {runId}</p>
      </aside>

      {/* Once the run ends, the result leads on small screens instead of sitting under the progress list. */}
      <section className={`space-y-6 ${done ? 'order-first md:order-none' : ''}`}>
        {done ? <DoneBanner done={done} /> : null}
        {proposal && waiting && !done ? <ConfirmForm runId={runId} proposal={proposal} picks={picks} record={record} /> : null}
        {!proposal && !done ? (
          <Panel>
            <p className="font-medium">Reading your photo</p>
            <p className="mt-1 text-sm text-text-secondary">The proposed fields appear here in a few seconds.</p>
          </Panel>
        ) : null}
        {proposal && !waiting && !done ? (
          <Panel>
            <p className="font-medium">Saving to Vaultry</p>
            <p className="mt-1 text-sm text-text-secondary">Creating the item and attaching your photo.</p>
          </Panel>
        ) : null}
      </section>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-border bg-bg-secondary p-6">{children}</div>;
}

function StageIcon({ status }: { status?: StageStatus }) {
  const base = 'h-5 w-5 shrink-0';
  if (status === 'done')
    return (
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-green-600 dark:text-green-400`} fill="currentColor">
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
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} animate-spin text-link`} fill="none">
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
      <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-text-muted`} fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10" cy="10" r="7" />
        <path d="M7 10h6" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`${base} text-border`} fill="none" stroke="currentColor" strokeWidth="2">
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
        <p className={`text-sm font-medium ${status ? 'text-text-primary' : 'text-text-muted'}`}>
          {label}
          {status && STATUS_WORDS[status] ? (
            <span className="ml-2 text-xs font-normal text-text-secondary">{STATUS_WORDS[status]}</span>
          ) : null}
          {seconds !== null && status === 'done' ? <span className="ml-2 text-xs font-normal tabular-nums text-text-muted">{seconds.toFixed(1)} s</span> : null}
        </p>
        {state?.detail ? <p className="text-xs text-text-secondary">{state.detail}</p> : null}
      </div>
    </li>
  );
}

function CostPanel({ cost }: { cost: CostEvent }) {
  return (
    <section aria-labelledby="cost-heading" className="space-y-2 rounded-lg border border-border bg-bg-secondary p-4 text-xs">
      <h2 id="cost-heading" className="font-medium text-text-primary">
        AI cost for this item: {cost.totalUsd > 0 ? `$${cost.totalUsd.toFixed(4)}` : 'pending'}
      </h2>
      <ul className="space-y-1 text-text-secondary">
        {cost.calls.map((c) => (
          <li key={c.step}>
            <span className="font-medium">{c.step}</span>: {c.servedModel}
            {c.servedModel !== c.requestedModel ? ' (fallback model)' : ''}, {(c.ms / 1000).toFixed(1)} s,{' '}
            {c.costUsd != null ? `$${c.costUsd.toFixed(4)}` : 'cost pending'}
          </li>
        ))}
      </ul>
      <p className="text-text-muted">Measured by AI Gateway. Zero data retention, no training on your photo.</p>
    </section>
  );
}

function doneSentence(done: DoneEvent): string {
  switch (done.outcome) {
    case 'created':
      return `${done.item?.name ?? 'The item'} is saved in Vaultry.`;
    case 'not_supported':
      return `This photo doesn't look like something Snap catalogs yet, so nothing was saved. Snap handles ${SUPPORTED_LIST}.`;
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
      <div className="space-y-4 rounded-lg border border-green-200 bg-green-50 p-6 dark:border-green-800 dark:bg-green-900/20">
        <div className="space-y-1">
          <p className="text-sm font-medium text-green-800 dark:text-green-300">Saved to Vaultry</p>
          <h1 className="text-2xl font-semibold tracking-tight">{done.item.name}</h1>
          <p className="text-sm text-text-secondary">
            It&apos;s in the demo collection with your photo, added by Snap.
            {done.item.replayed ? ' The first save went through; the retry got the same item back instead of making a duplicate.' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={done.item.url}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            Open it in Vaultry
          </a>
          <Link href="/" className="rounded-lg border border-border bg-bg-primary px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-secondary">
            Add another
          </Link>
          <Link href="/runs" className="self-center text-sm font-medium text-link underline underline-offset-4">
            See all runs
          </Link>
        </div>
      </div>
    );
  }
  const failed = done.outcome === 'failed';
  return (
    <div
      role={failed ? 'alert' : undefined}
      className={`space-y-3 rounded-lg border p-6 ${failed ? 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20' : 'border-border bg-bg-secondary'}`}
    >
      {failed ? <p className="font-semibold text-red-700 dark:text-red-300">Something went wrong</p> : null}
      <p className={failed ? 'text-sm text-red-700 dark:text-red-300' : 'text-text-primary'}>{doneSentence(done)}</p>
      {failed && done.detail ? <p className="break-words font-mono text-xs text-red-700 dark:text-red-300">{done.detail}</p> : null}
      <div className="flex flex-wrap gap-4">
        <Link href="/" className="inline-block text-sm font-medium text-link underline underline-offset-4">
          Try another photo
        </Link>
        <Link href="/runs" className="inline-block text-sm font-medium text-link underline underline-offset-4">
          See all runs
        </Link>
      </div>
    </div>
  );
}

function ConfirmForm({ runId, proposal, picks, record }: { runId: string; proposal: ProposalEvent; picks: Pick[]; record: CatalogRecord | null }) {
  const [values, setValues] = useState<Record<string, unknown>>(proposal.fields);
  // What a person has typed into a number field, so a half-typed "1." stays visible while values keeps the last valid number.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [cover, setCover] = useState<string | null>(null);
  const [sending, setSending] = useState<'save' | 'discard' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Fields the AI filled from knowledge. A catalog record the person accepts clears its fields from this set.
  const [inferred, setInferred] = useState(() => new Set(proposal.inferred));
  // Text longer than Vaultry accepts. Caught here, so the person shortens it
  // before Save rather than the run failing on Vaultry's 400 afterwards.
  const overLimit = useMemo(() => tooLong(proposal.kind, values), [proposal.kind, values]);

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
    const first = Object.keys(overLimit)[0];
    if (first) {
      setError('Shorten the highlighted field to save. Vaultry limits how long each field can be.');
      document.getElementById(`field-${first}`)?.focus();
      return;
    }
    const fields = { ...values, ...(COVER_KINDS.has(proposal.kind) ? { coverImageUrl: cover } : {}) };
    void send({ action: 'save', fields }, 'save');
  }

  function setField(key: string, raw: string, previous: unknown) {
    const trimmed = raw.trim();
    const pattern = NUMBER_FIELDS[key];
    if (pattern) setDrafts((d) => ({ ...d, [key]: raw }));
    const next = trimmed === '' ? null : pattern ? (pattern.test(trimmed) ? Number(trimmed) : previous) : raw;
    setValues((v) => ({ ...v, [key]: next }));
  }

  /** Copy a catalog record's fields over the AI's, and clear their check badges. */
  function applyFields(fromRecord: Record<string, unknown>) {
    setValues((v) => ({ ...v, ...fromRecord }));
    setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !(k in fromRecord))));
    setInferred((prev) => new Set([...prev].filter((k) => !(k in fromRecord))));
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
        <p className="text-sm text-text-secondary">Nothing is saved until you press Save. Edit any field that looks wrong.</p>
        <p className="text-sm text-text-secondary">
          <Badge /> means the AI filled it from collecting knowledge rather than reading it in the photo. Give those a second look.
        </p>
      </div>

      {picks.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-text-primary">
            {proposal.kind === 'comic_book' ? "Matching issues from Vaultry's Comic Vine lookup" : "Matching cards from Vaultry's catalog lookup"}
          </legend>
          <p className="text-xs text-text-secondary">Pick one to use its catalog image, or leave them all unselected.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {picks.slice(0, 3).map((c) => {
              const selected = cover !== null && cover === c.imageUrl;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCover(selected ? null : c.imageUrl)}
                  className={`rounded-lg border bg-bg-secondary p-2 text-left text-xs text-text-primary ${selected ? 'border-primary ring-2 ring-primary' : 'border-border hover:bg-bg-tertiary'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- remote catalog image */}
                  {c.imageUrl ? <img src={c.imageUrl} alt="" className="mb-1 w-full rounded" /> : null}
                  <span className="font-medium">{c.name}</span>
                  <span className="block text-text-secondary">{c.detail}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {record ? (
        <section aria-labelledby="record-heading" className="space-y-3 rounded-lg border border-border bg-bg-secondary p-5">
          <h2 id="record-heading" className="text-sm font-semibold text-text-primary">
            {record.heading}
          </h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {Object.entries(record.fields).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-text-secondary">{FIELD_LABELS[k] ?? k}</dt>
                <dd className="text-text-primary">{String(v)}</dd>
              </div>
            ))}
          </dl>
          {record.applied ? null : (
            <button
              type="button"
              onClick={() => applyFields(record.fields)}
              className="rounded-lg border border-border bg-bg-primary px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary"
            >
              Use these fields
            </button>
          )}
          <p className="text-xs text-text-muted">{record.note}</p>
        </section>
      ) : null}

      {groups.map((group) =>
        group.fields.length === 0 ? null : (
          <fieldset key={group.title} className="space-y-3 rounded-lg border border-border bg-bg-secondary p-5">
            <legend className="px-1 text-sm font-semibold text-text-primary">{group.title}</legend>
            {group.title === 'Condition' && (proposal.kind === 'coin' || proposal.kind === 'stamp') ? (
              <p className="text-xs text-text-secondary">A grade from a photo is an estimate. Confirm it against the item or its certificate.</p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {group.fields.map((key) => {
                const value = values[key];
                const id = `field-${key}`;
                if (BOOLEAN_FIELDS.has(key)) {
                  return (
                    <label key={key} htmlFor={id} className="flex items-center gap-2 text-sm text-text-primary">
                      <input id={id} type="checkbox" className="h-4 w-4 accent-primary" checked={value === true} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.checked }))} />
                      {FIELD_LABELS[key] ?? key}
                    </label>
                  );
                }
                return (
                  <div key={key} className={`space-y-1 text-sm ${key === 'name' ? 'sm:col-span-2' : ''}`}>
                    <label htmlFor={id} className="flex items-center gap-2 font-medium text-text-primary">
                      {FIELD_LABELS[key] ?? key}
                      {inferred.has(key) ? <Badge /> : null}
                    </label>
                    <input
                      id={id}
                      aria-invalid={key in overLimit || undefined}
                      aria-describedby={key in overLimit ? `${id}-limit` : undefined}
                      value={key in drafts ? drafts[key] : value == null ? '' : String(value)}
                      inputMode={key === 'weight' ? 'decimal' : NUMBER_FIELDS[key] ? 'numeric' : undefined}
                      placeholder="Unknown"
                      onChange={(e) => setField(key, e.target.value, value)}
                      className={`w-full rounded-lg border bg-bg-primary px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 ${key in overLimit ? 'border-red-500 focus:border-red-500 focus:ring-red-500' : 'border-border focus:border-primary focus:ring-primary'}`}
                    />
                    {key in overLimit ? (
                      <p id={`${id}-limit`} className="text-xs text-red-700 dark:text-red-300">
                        Vaultry accepts at most {overLimit[key]} characters here; this is {String(value).length}. Shorten it to save.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ),
      )}

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-6 flex gap-3 border-t border-border bg-bg-primary/95 px-6 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
        <button
          type="submit"
          disabled={sending !== null}
          className="flex-1 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50 sm:flex-none"
        >
          {sending === 'save' ? 'Saving...' : 'Save to Vaultry'}
        </button>
        <button
          type="button"
          disabled={sending !== null}
          onClick={() => void send({ action: 'discard' }, 'discard')}
          className="rounded-lg border border-border bg-bg-primary px-5 py-2.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-secondary disabled:opacity-50"
        >
          {sending === 'discard' ? 'Discarding...' : 'Discard'}
        </button>
      </div>
    </form>
  );
}

function Badge() {
  return (
    <span className="inline-flex rounded align-middle bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
      check
    </span>
  );
}
