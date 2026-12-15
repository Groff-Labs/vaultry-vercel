import type { GatewayProviderOptions } from '@ai-sdk/gateway';

/**
 * Model choices (decision D5), all through AI Gateway. Classify is a cheap
 * choice among eight kinds, so it runs on the small model; extract reads fine print
 * on coins and cards, so it gets the strong one. The fallback is a different
 * provider, so one provider's outage doesn't stop intake. All three are
 * zero-data-retention models in the Gateway catalog.
 *
 * Env overrides exist for the evals (compare models without a code change).
 */
export const MODELS = {
  classify: process.env.SNAP_CLASSIFY_MODEL ?? 'anthropic/claude-haiku-5.5',
  extract: process.env.SNAP_EXTRACT_MODEL ?? 'anthropic/claude-sonnet-5.5',
  fallback: process.env.SNAP_FALLBACK_MODEL ?? 'google/gemini-3.7-flash',
} as const;

/**
 * Gateway routing for every Snap call. Collectors' photos can show their
 * homes, so only providers with zero data retention and no prompt training
 * may serve them; the request fails rather than route elsewhere. `user`
 * attributes spend to the Vaultry tenant, so cost per tenant comes from the
 * Gateway's own reporting.
 */
export function gatewayOptions(step: 'classify' | 'extract', tenant?: string) {
  return {
    gateway: {
      models: [MODELS.fallback],
      zeroDataRetention: true,
      disallowPromptTraining: true,
      tags: ['snap', step],
      ...(tenant ? { user: tenant } : {}),
    } satisfies GatewayProviderOptions,
  };
}
