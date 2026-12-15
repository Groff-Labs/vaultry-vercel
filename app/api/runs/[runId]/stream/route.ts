import { getRun } from 'workflow/api';
import { hasSession } from '@/lib/session';

/**
 * The run's events as newline-delimited JSON. The page reconnects with
 * ?startIndex=<events it has> after a drop, so nothing is missed or repeated.
 * vercel.json lets Vercel end this function when the browser goes away; the
 * run and its durable stream carry on.
 */
export async function GET(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  if (!(await hasSession())) return new Response('Sign in first', { status: 401 });
  const { runId } = await params;
  const startIndex = Number(new URL(request.url).searchParams.get('startIndex') ?? 0) || 0;

  const events = getRun(runId).getReadable<unknown>({ startIndex });
  const encoder = new TextEncoder();
  const ndjson = events.pipeThrough(
    new TransformStream<unknown, Uint8Array>({
      transform(event, controller) {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      },
    }),
  );
  return new Response(ndjson, {
    headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
