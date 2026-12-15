/**
 * OpenTelemetry for Snap. Next.js calls register() once per server
 * instance. With this file in place Vercel no longer injects @vercel/otel
 * itself, so it's registered here, keeping the project name as the
 * service name.
 *
 * - Next.js framework spans and outbound fetch spans (AI Gateway, Blob,
 *   Vaultry) come from @vercel/otel.
 * - Workflow runtime spans come for free once a provider is registered;
 *   WORKFLOW_TRACE_MODE=continuous (a project env var) puts a whole run
 *   under one trace id.
 * - AI SDK 7 emits spans only after registerTelemetry. Each Snap call
 *   turns off input and output recording (lib/ai/vision.ts): the input is
 *   the collector's photo, which must not land in trace storage.
 */
import { OpenTelemetry } from '@ai-sdk/otel';
import { registerOTel } from '@vercel/otel';
import { registerTelemetry } from 'ai';

export function register() {
  registerOTel({ serviceName: process.env.VERCEL_PROJECT_NAME ?? 'vaultry-snap' });
  registerTelemetry(new OpenTelemetry());
}
