# Product feedback

Candid notes from building two products on Vercel: Snap (this repository, December 2026) and CDL Pilot (a permit-routing product, November 2026). Each says what happened and what I'd ask for.

## The short version

Workflow, AI Gateway and Vercel OIDC carried this build: durable runs with a human pause, model fallback with zero data retention and per-call cost, and a cross-cloud API call with no shared secret, each in a few lines. The friction was almost all in the gaps between the docs and the installed packages, and in errors that show up later or quieter than they should.

## From this build (Snap)

1. **`@vercel/oidc`: the README hides the custom audience.** The README's options for `getVercelOidcToken()` list `team`, `project` and `expirationBufferMs`; the installed types also accept `audience`, which is the option that makes a token safe to send to a third-party API. I found it in the `.d.ts` files. **Ask:** document `audience` in the README with a "calling your own API" example.
2. **AI SDK 7 Extractions has no boolean or enum fields.** Extractions looks made for "read the fields off this photo", but its field types are text, number, date, time, datetime, duration and list. A trading card needs booleans (autograph, memorabilia) and a closed set (the card's game), so I used `Output.object` with a zod schema instead. **Ask:** boolean and choice field types, or an escape hatch to a zod schema.
3. **`vercel curl` appears to swallow stdin.** Piping a password into `vercel curl ... -- --data-urlencode password@-` failed sign-in with no hint why; the same request reading the password from a file worked. **Ask:** pass stdin through to curl, or say in `--help` that it isn't.
4. **A Cache Components error appeared only at runtime, on a preview.** A server component read `Date.now()` during prerendering. The local production build passed; the preview threw "encountered the unstable value `Date.now()`" on the first request, and the fix (`await io()`) was one line. **Ask:** catch this at build time, the way other Cache Components violations are caught.
5. **Workflow silently depends on system environment variables.** The Vercel World is selected only when the project exposes system environment variables; without them, the build emits local output and runs never execute. Mine was on (I checked while chasing an unrelated issue), but nothing at build time says which World was chosen. **Ask:** print the selected World in the build log, and fail the build when a Vercel deployment would get the local World.
6. **Every Workflow build warns about ignored build scripts.** pnpm skips the install scripts of `@swc/core`, `cbor-extract` and `esbuild`, and the workflows compile fine without them. **Ask:** say in the Workflow docs whether these scripts are needed, so teams can approve or ignore them deliberately instead of living with the warning.

## From CDL Pilot (November 2026)

7. **Vercel Agent code review findings are hard to manage at volume.** Fixed findings stay open, there's no bulk action, and no API, so an agent that fixed the code couldn't close the tasks. **Ask:** auto-resolve when the flagged code changes, bulk actions, and an API.
8. **Rolling Releases stalled twice with no visible reason.** A release sat ACTIVE with no current stage and the canary at 0%, so a merged security fix never went live while the deployment list said Ready. **Ask:** show stage timers and why a release isn't advancing, and make "Ready but not receiving traffic" obvious.
9. **Tracing collected nothing until a sampling rule existed.** Instrumentation ran, but a project with no sampling rule collects zero traces, and nothing said so. **Ask:** warn when a project emits spans with no sampling rule, or default to a small rate.
10. **Blob conditional writes rejected a weak ETag** that Blob itself served once a file grew past about 1 KB. **Ask:** accept weak ETags in `ifMatch`, or document which form it expects.
11. **No per-tenant cost attribution across products.** AI Gateway has `user` and tags (Snap uses them); Sandbox, Workflow and Blob have nothing comparable, so every multi-tenant AI app rebuilds a cost ledger. **Ask:** one tenant dimension across billing.
