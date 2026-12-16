# Snap: photo intake for Vaultry on Vercel

For Vaultry's engineering lead. This is the proposal and the record of the first slice: what hurts today, where Vercel fits, what was built, how it was tested, and what comes next.

The short version is the 10-slide deck: [HTML](deck/index.html) or [PDF](deck/snap-deck.pdf).

## 1. The problem

Vaultry is a live multi-tenant SaaS for collectors, with paying customers and a one-person engineering team. It runs entirely on AWS: one Bun container on ECS Fargate serves both the Hono API (queries built with Drizzle ORM) and the React single-page app, behind CloudFront and a WAF. Aurora Serverless (Postgres) with row-level security per tenant is the system of record; photos live in S3.

Two problems, in order of business cost:

1. **Adding items by hand is the slowest part of onboarding.** A coin has dozens of numismatic fields and a trading card has its own set. Trials convert when they reach activation, and typing every field is where they stall.
   - Time to add one item by hand: 30 seconds for a common coin to 15 minutes for a rare one, most of it spent searching for the catalog details.
   - Trial activation and conversion rates: kept private.
2. **Releases are built for a team of one, with one gap.** The frontend and the API ship together in one container on ECS Fargate, with rolling deploys, so a fix reaches customers in minutes. The Dev environment is hibernated on purpose while the business bootstraps. The trade-off is that nobody sees a UI change before it ships, and rolling back means deploying an earlier image. Snap closes that gap without adding standing cost: a preview deployment for every pull request, and canary releases through Vercel Rolling Releases.

The business consequence: slow onboarding costs trial conversions, and coupled releases with no staging make every change slower and riskier for a team of one.

## 2. Architecture

The two sketches below are the short version. [docs/diagrams](diagrams/README.md) has six detailed diagrams: Vaultry on AWS today, where Snap fits, one run end to end, where each control sits, observability, and how a change ships.

### Today

```mermaid
flowchart LR
  user[Collector's browser] --> cf[CloudFront + WAF]
  cf --> ecs["ECS Fargate: one container<br/>Hono API + Drizzle ORM + React SPA"]
  ecs --> aurora[("Aurora Postgres<br/>row-level security per tenant")]
  ecs --> s3[("S3: photos, backups")]
  mkt[vaultry.app marketing site] --> s3m[("S3 + CloudFront<br/>static export")]
```

### With Snap (phase 1)

```mermaid
flowchart LR
  user[Collector's browser] --> cf
  subgraph aws [AWS: stays as it is]
    cf["CloudFront + WAF<br/>(the Vaultry app's domain)"]
    api["ECS: Hono API + SPA<br/>/api/v1/intake"]
    aurora[("Aurora<br/>RLS per tenant")]
    s3[("S3 photos")]
    cf -->|"everything else"| api --> aurora
    api --> s3
  end
  subgraph vercel [Vercel: new]
    app["Snap: Next.js app at /snap<br/>(upload, run page, confirm)"]
    blob[("Private Blob<br/>photos")]
    wf["Workflow run<br/>classify, extract, enrich,<br/>wait for a person, create"]
    gw["AI Gateway<br/>Sonnet 5.5, Haiku 5.5,<br/>Gemini 3.7 Flash fallback"]
    app -->|start, stream, resume| wf
    wf --> gw
    wf --> blob
  end
  cf -->|"/snap: Snap's own origin secret,<br/>only Snap's cookies"| app
  user -.->|client upload| blob
  wf ==>|"HTTPS + Vercel OIDC token<br/>(the only call into Vaultry)"| cf
```

Two arrows cross the boundary, and Vaultry controls both. Going in, the person reaches Snap through Vaultry's own CloudFront and WAF at `/snap`, so they never leave Vaultry's domain; Snap answers only requests carrying a secret that CloudFront adds, and CloudFront forwards only Snap's own cookie, never Vaultry's session. Coming back, Snap calls one narrow intake API with a Vercel OIDC token. Snap never touches Aurora or S3 directly, and Vaultry decides what that API may do.

**What stays on AWS, and why:**

- **The API, Aurora, S3, row-level security and tenant isolation.** This is the system of record, with years of tenant-safety work behind it. Nothing in the pain requires moving it.
- **Stripe billing and auth.** Working and regulated; untouched.
- **CloudWatch and Sentry.** They keep watching Vaultry; Vercel's observability covers only the new slice.
- **The AWS accounts and WAF.** The intake API is one more route behind the same edge, and the WAF turns away any intake request without a bearer token before it reaches the API.

## 3. Vercel choices and trade-offs

| Choice | Why | Trade-off, and the alternative |
|---|---|---|
| **Workflow** for each photo's run | Every side effect is a step whose result is recorded, so a crash or redeploy resumes from the last finished step: no second paid model call, no second item. The run pauses on a hook while a person checks the fields, and waits up to 24 hours using no compute. | The alternative is a queue plus a state table plus a scheduler for the timeout, which Vaultry would have to build and operate. The cost: workflow code must be deterministic (all I/O in steps), and its streams can only be written from steps. |
| **AI SDK structured output** (zod schemas) | Classify uses a closed choice (coin, card, comic, book, stamp, bullion, vehicle, other); extract uses one schema per type whose field names match Vaultry's detail fields. Every field the photo may not show is nullable, and the model lists the fields it inferred rather than read, so the confirm screen can flag them. | AI SDK 7 also ships experimental Extractions; it has no boolean or enum field types, which card fields need, so the stable API won. |
| **AI Gateway** | One API for three models. Haiku classifies (cheap), Sonnet extracts (reads fine print), and Gemini 3.7 Flash is a different-provider fallback. Every call sets zero data retention and no prompt training, because collectors' photos can show their homes. The Gateway's own record of each generation gives the measured cost per item, and the tenant is passed as the Gateway `user` for spend attribution. | Zero data retention narrows the providers that can serve a request; if none qualifies, the request fails rather than routing elsewhere. |
| **Private Blob, client upload** | The browser resizes the photo to 1600 px and uploads it straight to private storage with a short-lived token that only a signed-in session gets. The upload never passes through a function, so the 4.5 MB body limit doesn't apply; the run reads the photo back from Blob when it attaches it in Vaultry. | The alternative is a presigned S3 upload into Vaultry's bucket. That keeps photos in AWS (see the curveball notes) but needs a signing endpoint in Vaultry. |
| **Vercel OIDC instead of a shared secret** | Vaultry's intake API verifies the token's signature against the Vercel team issuer, a custom audience (`vaultry-intake`, so a token minted for anything else can't be replayed), the Vercel team and project ids (ids, not slugs, which can be renamed or reclaimed) and the environment. No secret exists on either side to leak or rotate. | Trust depends on Vercel's issuer and keys being reachable; if they aren't, intake answers 401. |
| **Tracing, logs, metrics and alerts** | One run is one trace, from the request that starts it through both model calls, the person's pause and the calls into Vaultry, so a slow or failed item is one search away. Structured logs carry the run id; custom metrics track runs by outcome, AI cost and latency per step and model, and Vaultry's response times; alerts fire on a failed production run, an error from Vaultry (not a lookup that finds no record), and AI spend over $2 a day. | AI SDK telemetry records the prompt by default, and here the prompt is the collector's photo, so every model call turns input and output recording off; spans keep model, tokens and timing. Logs and metrics are written only from steps, because the workflow function replays. Vaultry's own CloudWatch and Sentry stay where they are, so a cross-boundary incident means looking in two places. |
| **Vercel behind Vaultry's own edge** | Snap is served at `/snap` on the Vaultry app's domain through Vaultry's existing CloudFront and WAF, so a person goes from "Add from photo" in Vaultry to Snap and back without changing domain, and the WAF sees every request. This is the same pattern phase 2 would use to move the frontends. | Three things had to be designed rather than copied. CloudFront's managed "all viewer headers" policy forwards every cookie, which would send a signed-in customer's Vaultry session to Vercel, so `/snap` has its own policy (only Snap's session cookie and Vercel's canary cookie) plus an edge function that strips the rest and a build test that fails if any non-AWS origin could receive a Vaultry cookie. Snap gets its own origin secret, never the one that guards Vaultry's API, and refuses production requests without it, so the vercel.app address can't be used to go around the WAF (it redirects to `/snap`). And Next's image optimizer fetches images server-side, around CloudFront, so the sample thumbnails are plain files. |
| **Cache Components** | Every page ships a static shell from the CDN and streams the session-gated part in (partial prerendering). | Any read of request data or the clock must sit inside a Suspense boundary or follow `io()`; one such read broke sign-in on a preview until fixed. |

## 4. The working demo

- **App:** https://app.vaultry.app/snap
- **Snap login:** username `reviewer`; the password is sent separately.
- **Vaultry login** (to see the item land): `vercel-interviewer`, with a password and a TOTP key sent separately. It is a member of a dedicated demo tenant that holds made-up collectibles only.
- **Code:** this repository. The Vaultry side is a private repository; its design is summarized below and in Vaultry's ADR-025.

**Two-minute walkthrough:**

1. Start in Vaultry: sign in as the reviewer and press **Add from photo** in the sidebar, which opens Snap at `/snap` on the same domain. (Or open Snap directly at the demo URL.) Sign in to Snap, then take a photo of a coin, a card, a comic or a book, or pick one of the four public-domain samples.
2. Watch the run: *Identify the item*, *Read the details*, *Match Vaultry's catalog*. The match comes from Vaultry's own lookups through the intake API: Scryfall or Pokemon TCG for a Magic or Pokemon card, Comic Vine for a comic, the ISBN lookup for a book whose photo shows an ISBN, PSA's record for a card in a PSA slab, and NHTSA's decode for a readable VIN, which the run applies itself. Coins, stamps, bullion, raw sports cards and books without an ISBN skip it.
3. Check the fields. Ones marked **check** came from collecting knowledge, not from the photo. Edit anything, then press **Save to Vaultry**. Nothing is written before this.
4. Open the link to the item in Vaultry: it has your edits, your photo captioned "Added by Snap", and Snap as its creator.
5. The cost panel shows each model call, which model answered (and whether the fallback was used), its latency and its measured cost.
6. Optional: tick **Failure demo** before uploading. Vaultry saves the item, the run pretends the reply was lost, retries with the same idempotency key, and Vaultry returns the same item instead of a second one.

**What Vaultry gained (a separate, reviewed PR in Vaultry):** `/api/v1/intake` with four routes (list the demo tenant's collections, create an item, attach a photo, look up card candidates), OIDC verification, a dedicated demo tenant that a customer tenant can never match, handlers that run under that tenant's own row-level security and item cap, an idempotency table, two kill switches (one at deploy time, one an ops command that takes effect within 30 seconds), a 30-per-minute limit counted in Postgres, and an audit row for every call. Vaultry's full integration suite passed (1,206 tests) before it merged.

## 5. Rollout plan

Snap moves through five stages. Each has a gate to pass before the next, and each can be undone.

| Stage | What happens | Gate to the next stage |
|---|---|---|
| **Preview** | Every pull request gets its own Vercel deployment. CI runs lint, typecheck, build, Semgrep, osv-scanner and gitleaks, and `main` requires all six to pass. | Checks green and a person has used the preview. |
| **Validation** | A change to a prompt, schema or model re-runs the evals: 36 labeled public-domain or CC0 photos, scored per field, across three models. The preview is exercised up to the confirm screen. | Accuracy and cost per item hold against the last run. |
| **Canary** | Two kinds. By deployment: Vercel Rolling Releases sends a share of traffic to the new deployment (for example 10%, then 50%) before the rest. By audience: the demo tenant today, then opt-in beta tenants, then one plan tier, through a Vaultry entitlement. | The failed-run and intake-error monitors stay quiet and AI spend stays inside the budget. |
| **Cutover** | The rolling release completes and the entitlement turns on for every plan. | Done. |
| **Rollback** | Three levers, each at a different layer (below). | |

**Rollback levers, fastest first:**

1. **Vercel Instant Rollback.** The previous production deployment is still live, so production points back to it without a rebuild. During a rolling release, aborting sends all traffic back to the current deployment.
2. **`disable-snap`.** A Vaultry ops command. Intake answers 404 within 30 seconds, with no deploy on either side. Use it when the problem is what Snap writes, not how it renders.
3. **`INTAKE_API_ENABLED=false`.** Removes the intake surface from Vaultry entirely, at its next deploy.

**Two honest gaps.** Previews cannot save: Vaultry trusts only Snap's production deployment, so the save path is first proven in production, against the demo tenant. Rolling Releases is configured (10%, then a person approves, then 100%) and has run both ways: the first canary was aborted as a rehearsal, and the next was approved. The rehearsal found one gap: CloudFront dropped the cookie that keeps a visitor on one deployment, so a canary could flip between versions per request. Vaultry's infra now forwards that cookie to `/snap` too, and nothing else. After an abort, Vercel doesn't promote the next deploy on its own; the next rolling release is started by hand.

**Before real customers (between canary and cutover).** Four things change first:
- **Identity.** When a person clicks Add from photo, Vaultry issues a short-lived grant it signs itself, naming their tenant, their user and the collections they may write to. Intake checks it alongside the OIDC token: the token proves Snap is calling, the grant says on whose behalf. The tenant comes only from the grant, never from Snap's request, and Snap's shared login goes away.
- **Its own subdomain.** Snap moves from `/snap` to its own host, so its pages no longer share an origin with Vaultry (section 7).
- **Limits per tenant.** Rate limits, a monthly AI quota per plan and a kill switch per tenant. AI Gateway calls are already tagged by tenant, so spend per tenant is measurable now.
- **Terms.** Terms, privacy policy, subprocessor list and photo retention (section 7).

**Later: the frontends (design only).** The marketing site is already a static export, so it can move with little code change and a DNS cutover with a short TTL; rollback is pointing DNS back at the CloudFront distribution, which stays up until the move is proven. The single-page app would follow, released with Rolling Releases. Its open questions are cookies shared between the app and the API, CloudFront origin verification for the API, and WAF rules that would see Vercel's egress addresses. Every UI pull request would then get a preview. The API, its schedulers and Aurora stay on ECS; moving them is a much larger project and is not part of this proposal.

## 6. Success measures

| Kind | Measure | Today | Target or result |
|---|---|---|---|
| Business | Time to add an item | 30 s to 15 min by hand, including research | About 4 s from confirm to saved on a preview (including a simulated retry), plus the person's check; target under 30 s in all |
| Business | Trials reaching activation | Kept private | Measure after launch; no number claimed |
| Technical | Fields filled correctly | | 72 of 72 scored fields on 18 labeled public-domain photos with Sonnet 5.5, and the same with the Gemini fallback; Haiku 91.7%. A smoke test on museum photos, not a benchmark (below) |
| Technical | Fields filled correctly, comics and books | | 34 of 36 on 8 public-domain photos, the same on all three models; no model invented an ISBN |
| Technical | Fields filled correctly, stamps and bullion | | 50 of 50 on 10 public-domain or CC0 photos, with all three models. Graded cards and vehicles have no photo evals: no license-clear photo of a PSA slab or a VIN plate exists to publish |
| Technical | AI cost per item | | About a cent. Measured on real runs: $0.0079 to $0.0089 (classify about $0.0004, extract $0.0075 to $0.0084); across the three eval sets on Sonnet, $0.0096 to $0.0109. Target under $0.02 |
| Technical | Latency | | Classify 1.3 to 2.5 s; extract 2 to 4 s |
| Technical | Failure handling | | A lost Vaultry reply retried and returned the same item (tested on a preview). Provider fallback to Gemini 3.7 Flash is configured; not yet exercised by a real outage |
| Phase 2 | Release path | Rolling ECS deploy of the whole image; no UI preview | Preview per UI PR; rollback in under a minute |

**The eval** ([evals/README.md](../evals/README.md)): 18 public-domain photos (11 US coins, 7 T206 cards), labeled by looking at each photo. A photo showing only a coin's reverse has no readable date, so the correct answer is an empty year: a model scores by not guessing. Grade is not scored.

| Extract model | Classified | Fields right | Cost per item | Latency |
|---|---|---|---|---|
| Sonnet 5.5 (default) | 18 of 18 | 72 of 72 | $0.0096 | 3.4 s |
| Gemini 3.7 Flash (fallback) | 18 of 18 | 72 of 72 | $0.0038 | 5.9 s |
| Haiku 5.5 | 18 of 18 | 66 of 72 | $0.0014 | 5.7 s |

Haiku read every coin field correctly; its six misses were card fields left empty (set, brand, year on vintage cards), never a wrong value. So if the AI budget were halved, the answer is to route by what classify returns: Haiku for coins, Sonnet for cards, about $0.0043 per item on this set with no measured loss. The fallback matching the default means a provider outage costs latency, not accuracy. A second set added with comics and books (4 Golden Age covers, 4 books from 1851 to 1925) scored 34 of 36 on each of the three models, at $0.0109 an item on Sonnet; the misses were fields left empty on a cover that doesn't print them, plus one comic year off by one on Haiku, and no model invented an ISBN. A third set added with stamps and bullion (5 stamps from 1840 to 1947, 5 photos of 3 bars and cards) scored 50 of 50 on all three models. These are museum photos, both sides of each coin, and three were used while writing the prompts; 30 or more phone photos of real coins, slabs and modern cards come before any of these numbers is trusted in production.

## 7. Known limitations and risks

What I would tell you before kickoff.

**What it does not do yet**

- **One demo tenant, no per-user identity.** On purpose: a mistake in Snap or the model can't reach customer data. The OIDC token proves Snap is calling, not who it acts for. The signed grant in section 5 closes this.
- **Previews stop at Save.** Vaultry trusts only Snap's production deployment, so a preview gets as far as the confirm screen and then a 401.
- **Seven collection types:** coins, trading cards (raw or PSA-graded), comic books, books, stamps, bullion and vehicles. Each new type needs a schema, a prompt, a Vaultry mapping and its own evals. PSA's record needs a PSA entitlement on the demo tenant, which it doesn't have today, so a slab's fields come from what the model reads on the label.

**Risks, and what covers them**

- **Snap's pages share an origin with Vaultry.** Vaultry's session cookie never reaches Vercel's servers: CloudFront forwards only Snap's own cookie. But Snap's pages run on the same origin as Vaultry, so script served at `/snap` could call Vaultry's API with the signed-in person's session. Today that's our own code, shown only to demo users. Before every customer gets it, Snap moves to its own subdomain, or the Vercel team is run like production AWS: SSO, two-factor, few members and a strict CSP.
- **Model errors.** Rare varieties, worn dates and grades are the weak spots. A person confirms every field, grades are marked as estimates, and the eval set measures the rest.
- **Provider outage.** AI Gateway falls back to Gemini 3.7 Flash. Zero data retention depends on providers: if no qualifying provider is available for a model, the request fails rather than routing elsewhere.
- **Cost at scale.** About a cent an item today, under a project budget on AI Gateway. Per-tenant quotas come before general availability.
- **Shared egress and the WAF.** Calls arrive from Vercel's shared egress, so per-IP rules see one client. Intake has its own limit (30 a minute, counted in Postgres). The first version exempted the whole intake path from the AWS Common Rule Set and the multipart SQL-injection rule; that was too broad and is closed. Now only one request skips them: a multipart `POST` to `/api/v1/intake/items/<id>/photos`, whose photo the Common Rule Set's 8 KB body rule would block. Every other intake request gets both rule sets, and an edge rule blocks any intake request without a `Bearer ey...` token (every Vercel OIDC token is a JWT), with the path decoded first so an encoded path can't route around it. Behind that, the API verifies the token before it reads the body, caps the photo at 10 MB, accepts image types only and re-encodes the image.
- **Two ways in, one guarded.** The vercel.app address redirects to `/snap` on the Vaultry app's domain, and non-page requests to it get 403, so all traffic passes Vaultry's WAF. Previews stay on Vercel behind Vercel's deployment protection.
- **The network path is public.** The call into Vaultry crosses the internet over TLS to CloudFront, with an OIDC token. Secure Compute (an Enterprise feature) is the path if Vaultry ever requires a private connection.
- **Duplicates in two corners.** Photo attach has no idempotency key, so the step retries once at most, and a lost reply can add one duplicate photo. And if the API task dies between inserting an item and marking its key done, a retry after 60 seconds takes over the key and can create a second item. Both are documented in Vaultry's ADR-025.
- **Two places to look in an incident.** Snap's traces, logs and alerts are on Vercel; Vaultry's stay in CloudWatch and Sentry. Every Snap log line carries the run id to connect them.
- **Legal and product.** The UI says the fields are AI-proposed and marks inferred ones; a customer launch needs the same in Vaultry's terms and on the item. Vercel and the AI providers join the subprocessor list. Photos stay in Vercel Blob until they are cleaned up, so the retention period needs a decision. The lookup providers' terms need checking at commercial volume.

**What I need from you**

1. Who decides on terms, privacy, subprocessors and photo retention.
2. Any data-residency rule, for example that photos stay in `us-east-1`.
3. A monthly AI budget, and whether it is per plan or global.
4. Who watches Vercel's alerts, and the runbook for an issue that crosses both platforms.
5. Whether a private network path is a requirement, which would mean Enterprise for Secure Compute.

## 8. Development tooling

Built with Claude Code as the pair: one main session for design and integration, with parallel subagents for independent work (a read-only survey of Vaultry's codebase, the eval set, this write-up). AI output was checked, not trusted:

- **Before writing code against a library,** its installed docs were read. That caught the AI SDK 7 change from `image` to `file` message parts and the `audience` option missing from the `@vercel/oidc` README.
- **The model's output is typed** by zod schemas, and a person confirms every item before it is saved.
- **The eval set** (labeled from looking at each photo, not from file names) measures field accuracy and cost.
- **Vaultry's own gates** ran on its PR: typecheck, lint, 963 unit tests, the full Docker-Postgres integration suite, tenant-isolation checks, semgrep, gitleaks and OSV.
- **Every deliberate decision** is logged in [DECISIONS.md](DECISIONS.md) with its pull request and what later changed it.
- **This repository** runs gitleaks before every push, and the docs pass an automated plain-language check. Every pull request runs lint, typecheck, build, Semgrep, osv-scanner and gitleaks, and a ruleset on `main` requires all six. Production deploys go out as a 10% canary that a person approves or aborts.
