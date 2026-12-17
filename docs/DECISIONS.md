# Decisions

The deliberate decisions behind Snap, in the order they were made, and what later changed them. The history in this repository is the evidence: every entry links the pull request where it happened and the code that carries it. Decisions on Vaultry's side are recorded in Vaultry's own ADRs (ADR-025 for the intake API, ADR-026 for per-user sign-in); that repository is private, so they are cited by name.

How to read an entry: **Decision** is what was chosen, **Why** is the reason, **Alternatives** is what was set aside, **Where** points at the pull request and files, and **Later** says what changed afterwards, if anything did.

## Index

| Id | Date | Decision | PR |
|---|---|---|---|
| D1 | 2026-12-14 | A new Vercel team and project for Snap | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D2 | 2026-12-14 | Cross into Vaultry's real production API, not a mock | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D3 | 2026-12-14 | Augment now; Replace is design only | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), [#15](https://github.com/Groff-Labs/vaultry-vercel/pull/15) |
| D4 | 2026-12-14 | One shared test user for Snap | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D5 | 2026-12-14 | A model per step, a fallback, and evals to choose them | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D6 | 2026-12-14 | Reviewers see the result in Vaultry itself | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D7 | 2026-12-14 | Business numbers stay private | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), [#12](https://github.com/Groff-Labs/vaultry-vercel/pull/12) |
| D8 | 2026-12-14 | Workflow for each run, not a queue and a state table | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D9 | 2026-12-14 | Private Blob with a client upload | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D10 | 2026-12-14 | Vercel OIDC instead of a shared secret | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D11 | 2026-12-14 | The run id is the idempotency key | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D12 | 2026-12-14 | A person confirms every write | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D13 | 2026-12-14 | Cache Components, and the clock read only at request time | [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) |
| D14 | 2026-12-14 | One trace per run, with the photo kept out of it | [#2](https://github.com/Groff-Labs/vaultry-vercel/pull/2) |
| D15 | 2026-12-14 | Narrow the WAF exemption for intake | [#3](https://github.com/Groff-Labs/vaultry-vercel/pull/3) |
| D16 | 2026-12-14 | Serve Snap at /snap behind Vaultry's own edge | [#4](https://github.com/Groff-Labs/vaultry-vercel/pull/4), [#7](https://github.com/Groff-Labs/vaultry-vercel/pull/7), [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8) |
| D17 | 2026-12-14 | Snap's own origin secret, failing closed | [#5](https://github.com/Groff-Labs/vaultry-vercel/pull/5), [#6](https://github.com/Groff-Labs/vaultry-vercel/pull/6) |
| D18 | 2026-12-14 | Vaultry's session cookie never reaches Vercel | [#4](https://github.com/Groff-Labs/vaultry-vercel/pull/4), [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8) |
| D19 | 2026-12-14 | Vaultry trusts only Snap's production deployment | [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8) |
| D20 | 2026-12-14 | The same checks Vaultry's repositories require | [#9](https://github.com/Groff-Labs/vaultry-vercel/pull/9) |
| D21 | 2026-12-15 | Look like Vaultry and follow its theme | [#11](https://github.com/Groff-Labs/vaultry-vercel/pull/11) |
| D22 | 2026-12-15 | More kinds, each earning its way in with evals | [#12](https://github.com/Groff-Labs/vaultry-vercel/pull/12), [#16](https://github.com/Groff-Labs/vaultry-vercel/pull/16) |
| D23 | 2026-12-15 | PSA lookups follow the tenant's own entitlement | [#16](https://github.com/Groff-Labs/vaultry-vercel/pull/16) |
| D24 | 2026-12-15 | Release through Rolling Releases | [#15](https://github.com/Groff-Labs/vaultry-vercel/pull/15), [#17](https://github.com/Groff-Labs/vaultry-vercel/pull/17) |
| D25 | 2026-12-15 | Per-user sign-in designed, not built | [#17](https://github.com/Groff-Labs/vaultry-vercel/pull/17) |
| D26 | 2026-12-15 | Run history from plaintext run attributes | [#24](https://github.com/Groff-Labs/vaultry-vercel/pull/24) |
| D27 | 2026-12-15 | Up to four photos of one item | [#28](https://github.com/Groff-Labs/vaultry-vercel/pull/28) |
| D28 | 2026-12-16 | A sign-in audit trail on the shared login | [#30](https://github.com/Groff-Labs/vaultry-vercel/pull/30) |
| D29 | 2026-12-16 | Take photos with the camera in the page | this PR |

## Entries

### D1. A new Vercel team and project for Snap

- **Decision:** a new Vercel team, "vaultry", on the Pro plan, with one project, `vaultry-snap`. The feature is called Snap in the UI.
- **Why:** Snap's spend, logs and access stay separate from anything else, and the team's settings (budgets, monitors, sampling) are Snap's alone.
- **Alternatives:** a project in an existing account, which would mix Snap's spend, logs and settings with other work.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `README.md`.
- **Later:** the team runs on a Pro trial, so Vercel Agent code review isn't available. Snap didn't need it: CI review gates are in D20.

### D2. Cross into Vaultry's real production API, not a mock

- **Decision:** Snap creates items through a new intake API in Vaultry's production app, behind two kill switches and limited to one demo tenant of made-up data.
- **Why:** the assessment asks the demo to cross a real boundary. Vaultry has only production, so the API is built to be safe there: it can never reach a customer tenant.
- **Alternatives:** a realistic mock, kept as the fallback if the API wasn't live in time.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `lib/vaultry.ts`; Vaultry's ADR-025.
- **Later:** the API grew from coins and cards to eight kinds (D22).

### D3. Augment now; Replace is design only

- **Decision:** Snap adds a new slice beside Vaultry's stack on AWS. Moving Vaultry's own frontends to Vercel stays a design.
- **Why:** the pain worth solving first is manual item entry. Moving the frontends changes cookies, origin verification and WAF rules for a live app, which needs its own project.
- **Alternatives:** moving the marketing site or the single-page app as part of this work.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) and [#15](https://github.com/Groff-Labs/vaultry-vercel/pull/15), `docs/SUBMISSION.md` section 5.
- **Later:** an assessment of moving the API too put it at several months, so the frontend move stays design only and the API stays on ECS.

### D4. One shared test user for Snap

- **Decision:** one Snap login (`reviewer`) for everyone, with an HMAC-signed session cookie and a timing-safe credential check.
- **Why:** the assessment needs a test user, and a shared login keeps Snap independent of Vaultry's auth for the first slice.
- **Alternatives:** signing in through Vaultry, which needs new Vaultry auth surface (see D25).
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `lib/session.ts`, `app/api/login/route.ts`.
- **Later:** D25 designs the replacement.

### D5. A model per step, a fallback, and evals to choose them

- **Decision:** Haiku 5.5 classifies, Sonnet 5.5 extracts, and Gemini 3.7 Flash is the fallback from a different provider, all through AI Gateway. Every call sets zero data retention and no prompt training, and passes the tenant as the Gateway user for spend attribution.
- **Why:** classifying is cheap and easy, while extraction has to read fine print. A second provider covers an outage. Collectors' photos can show their homes, so retention and training are off.
- **Alternatives:** one model for both steps, or a provider SDK without a gateway. Both were measured in the evals: Haiku was cheapest but missed fields on extraction.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `lib/ai/models.ts`, `lib/ai/vision.ts`, `evals/`.
- **Later:** each new kind brought its own eval photos (D22).

### D6. Reviewers see the result in Vaultry itself

- **Decision:** a shared Vaultry login, `vercel-interviewer`, is a member of the Snap demo tenant, with a password and two-factor like every password account in Vaultry.
- **Why:** reviewers should see the saved item in the real product, not only Snap's success screen.
- **Alternatives:** screenshots of Vaultry, or a read-only role, which Vaultry doesn't have.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `README.md`; Vaultry's ADR-025.

### D7. Business numbers stay private

- **Decision:** the write-up says Vaultry has paying customers and gives the time to add an item by hand (30 seconds to 15 minutes, including research). Revenue, activation and conversion stay private.
- **Why:** it's a real business. The problem statement needs the shape of the pain, not the financials.
- **Alternatives:** publishing exact figures.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), [#12](https://github.com/Groff-Labs/vaultry-vercel/pull/12), `docs/SUBMISSION.md` sections 1 and 6.
- **Later:** a Dev environment cost figure was dropped from the problem statement: at about the price of one PrivateLink connection, it wasn't a real driver.

### D8. Workflow for each run, not a queue and a state table

- **Decision:** each photo is one durable Workflow run. Every side effect is a step, and the run waits on a hook for up to 24 hours while a person checks the fields.
- **Why:** a crash or redeploy resumes from the last finished step, so there's no second paid model call and no second item. Waiting costs no compute.
- **Alternatives:** a queue, a state table and a scheduler for the timeout, which Vaultry would have to build and operate.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `workflows/intake.ts`, `lib/emit.ts`.

### D9. Private Blob with a client upload

- **Decision:** the browser resizes the photo to 1600 px and uploads it straight to private Blob with a short-lived token that only a signed-in session gets.
- **Why:** the upload never passes through a function, so the 4.5 MB body limit doesn't apply, and photos aren't public.
- **Alternatives:** a presigned upload into Vaultry's S3 bucket, which keeps photos in AWS but needs a signing endpoint in Vaultry.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `app/uploader.tsx`, `app/api/upload/route.ts`, `lib/photos.ts`.
- **Later:** the upload-completed callback was removed in [#6](https://github.com/Groff-Labs/vaultry-vercel/pull/6), because it couldn't carry the origin secret (D17).

### D10. Vercel OIDC instead of a shared secret

- **Decision:** every call into Vaultry carries a Vercel OIDC token with the audience `vaultry-intake`. Vaultry checks the signature against the team's issuer, then pins the team id, the project id and the environment.
- **Why:** no secret exists on either side to leak or rotate, and the token says which deployment is calling. Ids, not slugs, because a slug can be renamed or reclaimed.
- **Alternatives:** a hashed bearer token like Vaultry's agent API.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `lib/vaultry.ts`; Vaultry's ADR-025.
- **Later:** trust was narrowed to production only (D19).

### D11. The run id is the idempotency key

- **Decision:** the create call sends the Workflow run id as its `Idempotency-Key`. A retry after a lost reply gets the same item back.
- **Why:** Workflow retries steps, so the create has to be safe to repeat. A key that already identifies the run needs no extra state.
- **Alternatives:** a key generated per attempt, which defeats the purpose; or a lookup by name, which can match the wrong item.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `workflows/intake.ts` (the create and photo steps), `lib/vaultry.ts`.
- **Later:** the home page has a failure demo that drops Vaultry's first reply, to show the retry returning the same item. Attaching the photo isn't idempotent on Vaultry's side, so it retries once at most.

### D12. A person confirms every write

- **Decision:** the model only proposes fields. Nothing is written to Vaultry until a person saves the confirm form, and inferred fields and grades are marked for checking.
- **Why:** a wrong grade or year in a collector's inventory costs trust. The model never writes to Vaultry.
- **Alternatives:** auto-saving above a confidence threshold.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1), `workflows/intake.ts` (the confirm hook), `lib/schemas/confirm.ts`, `app/runs/[runId]/run-view.tsx`.

### D13. Cache Components, and the clock read only at request time

- **Decision:** pages ship a static shell and stream the session-gated part. Code that reads the clock calls `io()` from `next/cache` first.
- **Why:** a fast static shell from the CDN. Reading `Date.now()` during prerender broke sign-in on a preview until the read moved behind `io()`.
- **Alternatives:** fully dynamic pages.
- **Where:** [#1](https://github.com/Groff-Labs/vaultry-vercel/pull/1) (commit `3cd83d0`), `lib/session.ts`.

### D14. One trace per run, with the photo kept out of it

- **Decision:** one run is one trace, from the request that starts it through both model calls, the person's pause and the calls into Vaultry. Model spans keep model, tokens and timing but never record inputs or outputs. Structured logs carry the run id. Custom metrics cover runs, AI cost and latency, and three monitors alert on failures, Vaultry errors and spend.
- **Why:** a slow or failed item should be one search away. The prompt is the collector's photo, so it stays out of telemetry.
- **Alternatives:** the AI SDK's default telemetry, which records prompts.
- **Where:** [#2](https://github.com/Groff-Labs/vaultry-vercel/pull/2), `instrumentation.ts`, `lib/ai/vision.ts`, `lib/log.ts`, `lib/metrics.ts`.
- **Later:** logs and metrics are written only from steps, because the workflow function replays.

### D15. Narrow the WAF exemption for intake

- **Decision:** only one intake request skips the AWS managed rule sets: the multipart photo upload, whose body the 8 KB rule would block. A new edge rule blocks any intake request without a `Bearer` token, with the path decoded first.
- **Why:** the first version exempted the whole intake path, which was too broad.
- **Alternatives:** keeping the path-wide exemption and relying on the API's own checks.
- **Where:** [#3](https://github.com/Groff-Labs/vaultry-vercel/pull/3), `docs/SUBMISSION.md` section 7; the rule lives in Vaultry's infrastructure.

### D16. Serve Snap at /snap behind Vaultry's own edge

- **Decision:** Snap runs under `basePath: '/snap'` and is served at `app.vaultry.app/snap` through Vaultry's CloudFront and WAF. A person goes from "Add from photo" in Vaultry to Snap and back without changing domain.
- **Why:** the WAF sees every request, and it feels like part of Vaultry.
- **Alternatives:** Snap on its own vercel.app address, the first version; or its own subdomain.
- **Where:** [#4](https://github.com/Groff-Labs/vaultry-vercel/pull/4), [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8), `next.config.ts`, `lib/base-path.ts`.
- **Later:**
  - Behind CloudFront, Next's image optimizer fetched originals around the edge and got 403, so the sample thumbnails became plain files ([#7](https://github.com/Groff-Labs/vaultry-vercel/pull/7)).
  - Serving on Vaultry's origin means Snap's scripts share Vaultry's origin. Moving Snap to its own subdomain was considered and deferred until after the submission, as a gate before any real tenant uses Snap.

### D17. Snap's own origin secret, failing closed

- **Decision:** in production, `proxy.ts` answers only requests that carry `x-snap-origin-verify`, a secret CloudFront adds that is Snap's own, never the one that guards Vaultry's API. With no secret configured it answers 503. A direct page visit to the vercel.app address is redirected to `/snap`.
- **Why:** without it, the vercel.app address would be a way around the WAF.
- **Alternatives:** reusing the secret that guards Vaultry's load balancer, which would hand that secret to a third party.
- **Where:** [#5](https://github.com/Groff-Labs/vaultry-vercel/pull/5), [#6](https://github.com/Groff-Labs/vaultry-vercel/pull/6), `proxy.ts`.
- **Later:** #5 merged into its stacked base branch instead of `main`, so #6 replaced it, with a fix: a request that came through CloudFront with a wrong secret gets 403 instead of a redirect that would loop.

### D18. Vaultry's session cookie never reaches Vercel

- **Decision:** the `/snap` behavior has its own origin request policy that forwards only Snap's cookie, an edge function strips every other cookie, and a build test in Vaultry's infrastructure fails if any non-AWS origin could receive a Vaultry cookie. Snap's own cookie is scoped to `Path=/snap`.
- **Why:** CloudFront's managed "all viewer headers" policy forwards every cookie, which would send a signed-in customer's Vaultry session to Vercel.
- **Alternatives:** the managed policy, which was the first draft.
- **Where:** [#4](https://github.com/Groff-Labs/vaultry-vercel/pull/4) (cookie path), [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8), `docs/SUBMISSION.md` section 3; the policy and the test live in Vaultry's infrastructure.
- **Later:** Rolling Releases needed one more cookie through, Vercel's canary bucket cookie (D24). It carries a deployment id, and the build test still passes.

### D19. Vaultry trusts only Snap's production deployment

- **Decision:** Vaultry's intake API accepts OIDC tokens from Snap's production environment only.
- **Why:** a preview runs code nobody has merged yet. It shouldn't be able to write to a production system.
- **Alternatives:** trusting previews too, the first version.
- **Where:** [#8](https://github.com/Groff-Labs/vaultry-vercel/pull/8) (commit `2e1646a`), `README.md`; Vaultry's ADR-025.
- **Later:** previews stop at Save with a 401, which the rollout plan names as a gap.

### D20. The same checks Vaultry's repositories require

- **Decision:** `main` requires Lint and typecheck, Build, Semgrep, osv-scanner and gitleaks, under the same names as Vaultry's other repositories. Force-pushes and deleting `main` are blocked, and Dependabot opens grouped updates that wait for a person.
- **Why:** this repository goes public and deploys production on merge.
- **Alternatives:** relying on Vercel's preview build alone.
- **Where:** [#9](https://github.com/Groff-Labs/vaultry-vercel/pull/9), `.github/workflows/`, `pnpm-workspace.yaml` (overrides for two transitive advisories).
- **Later:** a Dependabot bump of the pnpm setup action works but waits until after the submission rather than changing CI two days before the deadline.

### D21. Look like Vaultry and follow its theme

- **Decision:** Snap uses Vaultry's colors and components, re-created rather than copied. It follows the light, dark or high-contrast choice a person made in Vaultry, read from the same origin, and falls back to the OS setting.
- **Why:** Snap should feel like part of Vaultry, not a separate site.
- **Alternatives:** Snap's own look.
- **Where:** [#11](https://github.com/Groff-Labs/vaultry-vercel/pull/11), `lib/theme.ts`, `app/globals.css`.
- **Later (2026-12-15):** Snap gained its own theme switcher in the header, because changing the theme meant going back to Vaultry. It writes the same `vaultry-theme` entry Vaultry reads, changing only `state.theme` and keeping every other field, so Vaultry still defines the format and a choice made in either app shows in both. Vaultry reads the entry when it loads, so an open Vaultry tab picks up a change on its next reload.

### D22. More kinds, each earning its way in with evals

- **Decision:** Snap went from coins and cards to eight kinds: comic books and books, then stamps, bullion, PSA-graded cards and vehicles. Vaultry's intake keeps an allowlist of collection types. Each kind brings a schema, a classifier option and its own eval photos, and kinds with an identifier use Vaultry's existing lookups: Comic Vine, ISBN, PSA certificates and NHTSA VIN decoding.
- **Why:** reading one identifier and letting a trusted lookup fill the rest is the strongest pattern. The allowlist keeps writes to kinds that have been measured.
- **Alternatives:** opening every collection type at once with one generic prompt.
- **Where:** [#12](https://github.com/Groff-Labs/vaultry-vercel/pull/12), [#16](https://github.com/Groff-Labs/vaultry-vercel/pull/16), `lib/schemas/`, `lib/records.ts`, `evals/`.
- **Later:** a coin rule was set: anything with a face value is a coin, including bullion coins; bars and rounds are bullion. PSA slabs and VIN plates have no eval photos, because no clearly public-domain image was found that doesn't identify a private vehicle.

### D23. PSA lookups follow the tenant's own entitlement

- **Decision:** the intake PSA lookup applies the same rule as a person's lookup in Vaultry: the tenant needs its own PSA key or the billed Managed PSA add-on. The demo tenant has neither, so the lookup answers 503, and Snap keeps the fields the model read from the slab label.
- **Why:** an intake path must not become a way around billing.
- **Alternatives:** exempting the demo tenant.
- **Where:** [#16](https://github.com/Groff-Labs/vaultry-vercel/pull/16), `workflows/intake.ts` (the enrich step); Vaultry's ADR-025.

### D24. Release through Rolling Releases

- **Decision:** production deploys go out as a 10% canary that a person approves or aborts. Skew Protection keeps each page on its own deployment's server code.
- **Why:** a change reaches some visitors before all of them, with a one-step way back.
- **Alternatives:** Instant Rollback alone, which acts only after everyone has the change.
- **Where:** [#15](https://github.com/Groff-Labs/vaultry-vercel/pull/15), [#17](https://github.com/Groff-Labs/vaultry-vercel/pull/17), `docs/SUBMISSION.md` section 5.
- **Later:**
  - Behind CloudFront, Vercel's bucket cookie was stripped, so a visitor could switch deployments between requests. Vaultry's infrastructure now forwards that one cookie, verified by requests sticking to the canary.
  - The first canary was aborted on purpose, to rehearse an incident.
  - After an abort, Vercel doesn't start the next canary by itself, so the next release was started by hand and approved.

### D25. Per-user sign-in designed, not built

- **Decision:** Snap will sign people in through Vaultry with a one-time code. Snap starts with a state cookie, Vaultry issues a 60-second single-use code after its own sign-in, and Snap redeems it with its OIDC token for a 30-minute grant signed by Vaultry. Every intake call then carries both the token and the grant, and the tenant comes only from the grant.
- **Why:** one sign-in for people, writes attributed to the real person, and the path to real tenants. It changes production auth, so it waits for a review rather than shipping the night before a submission.
- **Alternatives:** reading Vaultry's session from Snap's browser code, forwarding Vaultry's session cookie, or a full OAuth provider in Vaultry.
- **Where:** [#17](https://github.com/Groff-Labs/vaultry-vercel/pull/17), `docs/diagrams/07-sign-in-through-vaultry.svg`; Vaultry's ADR-026.

### D26. Run history from plaintext run attributes

- **Decision:** `/snap/runs` lists recent runs, newest first, with the item, its kind, how the run ended and a link to the item in Vaultry. The workflow writes those facts as run attributes (`setAttributes`) from the steps that know them, and the page lists runs through Workflow's Storage API with `resolveData: 'none'`.
- **Why:** on Vercel, Workflow encrypts each run's input, output and stream with a per-run key, so a run list can't read an item's name from them. Attributes are the documented plaintext metadata for listing and filtering runs. They hold demo data only: kind, name, outcome, the Vaultry link and the photo's Blob path, never the fields a person edited. The Storage API shows a run the moment it starts; the Analytics API serves a plan-limited window that trails the live state by a few seconds. Writes are best effort, so a label can never fail a run.
- **Alternatives:** decrypting each run's output with `getRun` (one call per row and only for finished runs), a table of runs in Vaultry or Blob (a second store to keep in step), or the Analytics API.
- **Where:** [#24](https://github.com/Groff-Labs/vaultry-vercel/pull/24): `lib/run-labels.ts`, `lib/history.ts`, `app/runs/page.tsx`, the label writes in `workflows/intake.ts`. Runs from before it show as "Finished" with no name.

### D27. Up to four photos of one item

- **Decision:** a run takes one to four photos of the same item. Classify reads only the first photo; extract reads all of them in one model call, told they show one item from different sides; after the save, each photo is attached as its own step, in order, so the first is the item's primary photo. One photo sends exactly what Snap sent before, and the drop zone and samples still start a run in one click; several photos go through a separate "Add up to 4 photos" tray.
- **Why:** the back of a card, a coin's reverse, a bar's assay card or an ISBN on a copyright page often holds the fields the front lacks. One extract call lets the model reconcile the photos itself, at about the cost of one longer call. Classifying the first photo is enough to tell what the item is, and keeps that call cheap. One attach per step keeps each upload retried on its own; the first behaves as it always has, and a later one Vaultry refuses (its photo cap, say) is reported without undoing the save.
- **Alternatives:** one extract call per photo and a merge in code (more calls, and conflicting fields to settle by rule), or classifying every photo (more cost for the same answer).
- **Where:** `lib/run-input.ts` (accepts the old one-photo input too), `lib/ai/vision.ts`, `workflows/intake.ts`, `app/api/runs/route.ts`, `app/uploader.tsx`, the run page.

### D28. A sign-in audit trail on the shared login

- **Decision:** the sign-in form has an optional "Your name" field. The name and a random session id live inside the signed `snap_session` value (format `v2`, HMAC over every field), and every sign-in attempt writes one `snap.login` log line with the outcome, the IP address (the first `x-forwarded-for` entry) and a short browser label, plus the name and session id on success, and counts toward the `snap.logins` metric by outcome. Each run carries the name and session id as run attributes, so History shows who ran what.
- **Why:** everyone signs in as `reviewer`, so the login alone can't tell reviewers apart, and the person running the demo wants to know who has looked. The name and id go inside the existing cookie because CloudFront forwards only Snap's session cookie (and Vercel's canary cookie) to Snap; a new cookie would never arrive. The IP address and browser are logged because they are what distinguishes visitors without accounts, and the form says so under the button. Nothing is stored beyond Vercel's own log retention, and the password and cookie are never logged.
- **Alternatives:** a login per reviewer (accounts to issue and revoke for a short demo), a separate audit table (a store to run for a handful of rows), or logging nothing and guessing from run times.
- **Where:** [#30](https://github.com/Groff-Labs/vaultry-vercel/pull/30): `lib/session.ts` (the `v2` format, `readSession`, `cleanName`), `lib/audit.ts`, `app/api/login/route.ts`, `app/api/logout/route.ts`, `app/login/page.tsx`, the `by` and `session` labels in `lib/run-labels.ts` and `app/api/runs/route.ts`, and History. Sessions in the older format are refused, so everyone signs in once more after this ships.

### D29. Take photos with the camera in the page

- **Decision:** a "Use camera" button opens a dialog with a live preview from the browser's own `getUserMedia` (rear camera first on phones, Switch camera when there is more than one), Take photo, then Use photo or Retake. The shot is a JPEG from a canvas and goes through the same pipeline as a chosen file: one photo starts the run; in the multi-photo tray it adds a photo, so a person can shoot the front and the back.
- **Why:** on a laptop the file picker can't reach the webcam, and on a phone the picker's camera mode varies by browser. A dialog gives one flow everywhere, with a retake before anything uploads.
- **Alternatives:** a scanning library such as html5-qrcode (a dependency for something the browser does natively; barcode scanning is a separate follow-up), or relying on the file input's `capture` attribute alone (kept as is: the drop zone still offers it).
- **The camera turns off whenever it isn't needed:** after each shot, on Cancel or Escape, when the page is hidden (React Activity) or unmounted. A stream that arrives after the dialog closed is stopped at once.
- **Headers:** nothing blocked the camera: CloudFront's `/snap` behaviors set no Permissions-Policy, and Vaultry's own policy (`camera=(self)`) is set by Vaultry's API on its own responses, not on Snap's. Snap now sends `Permissions-Policy: camera=(self), microphone=(), geolocation=()` on every response: the camera for Snap's own pages only, the rest off.
- **Where:** this PR: `app/components/camera-capture.tsx`, `app/uploader.tsx`, `next.config.ts`.

