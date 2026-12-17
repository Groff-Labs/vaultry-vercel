# Snap for Vaultry

Snap adds an item to a Vaultry collection from a photo. Take a picture of a coin, a trading card (raw or in a PSA slab), a comic book, a book, a stamp, a bullion bar or a vehicle's VIN plate, check and edit the fields it proposes, and save: the item lands in Vaultry with your photo. [Vaultry](https://vaultry.app) is a live multi-tenant SaaS for collectors that runs on AWS; adding items by hand is the slowest part of its onboarding. Snap is the first slice of Vaultry on Vercel: it runs beside the AWS stack and crosses into it through one narrow, OIDC-authenticated API.

The full write-up for Vaultry's engineering lead is in [docs/SUBMISSION.md](docs/SUBMISSION.md).

## Try it

**1. Snap, the new app on Vercel**

- URL: https://app.vaultry.app/snap
- Username: `reviewer`
- Password: sent separately

Pick one of the 16 public-domain samples (coins, cards, comics, books, stamps, bullion) or photograph something of your own, check the fields, and save. **History** in the header lists every run on this login.

**2. Vaultry, the existing app on AWS, to see the item land**

- URL: https://app.vaultry.app
- Username: `vercel-interviewer`
- Password and two-factor key: sent separately. Add the key to any authenticator app.

After you save in Snap, **Open in Vaultry** takes you to the new item, with its photo. **Add from photo** in Vaultry's sidebar brings you back to Snap.

Both logins reach only a dedicated Vaultry demo tenant with made-up items, so feel free to try anything.

## How it works

- Snap is served at `/snap` on the Vaultry app's own domain, through Vaultry's CloudFront and WAF; in Vaultry's demo tenant, "Add from photo" opens it. Snap answers only requests that carry CloudFront's origin secret, and CloudFront forwards only Snap's session cookie and Vercel's canary cookie, never Vaultry's.
- The browser resizes the photo to 1600 px and uploads it straight to private Vercel Blob with a short-lived token. Up to four photos of one item work too (front, back, a label or an ISBN): they are read together and all attached.
- **Use camera** takes the photo in the page, on a phone or a laptop webcam, with a retake before anything uploads; it works in the multi-photo tray too.
- A durable Workflow run classifies the photo (Haiku 5.5), then extracts typed fields (Sonnet 5.5, with Gemini 3.7 Flash as a different-provider fallback), all through AI Gateway with zero data retention.
- Where Vaultry has a catalog lookup, the run asks it for matches: Scryfall and Pokemon TCG for cards, a PSA cert on a slab, Comic Vine for comics, an ISBN for books, and NHTSA for a VIN.
- The run pauses until a person checks the fields; fields the model inferred rather than read are flagged. Nothing is written before the person saves.
- Snap then creates the item in Vaultry with the run id as the idempotency key, so a retry never makes a second item, and attaches the photo.
- The run page streams each step live and shows each model call's latency and measured cost.
- `/snap/runs` lists recent runs from everyone using the demo login: the item, how it ended, and a link to it in Vaultry.

## Where things live

| Path | What |
|---|---|
| `workflows/intake.ts` | The durable run: every side effect is a step |
| `lib/ai/` | Model choices, Gateway routing options, classify and extract |
| `lib/schemas/` | What the model proposes for each kind (coin, card, comic, book, stamp, bullion, vehicle), and what a person confirms |
| `lib/vaultry.ts` | The only code that calls Vaultry: a Vercel OIDC token, no shared secret |
| `app/` | Pages and API routes: sign-in, upload, start a run, stream it, confirm |
| `evals/` | Labeled sample photos and the accuracy and cost evaluation ([evals/README.md](evals/README.md)) |

**The Vaultry side** lives in Vaultry's private repository: an intake API (`/api/v1/intake`) that verifies the Vercel OIDC token's issuer, audience, team, project and environment, reaches only a dedicated demo tenant under that tenant's own row-level security, keeps an idempotency key per create, and has two kill switches. Its design is recorded in Vaultry's ADR-025.

## Run it locally

```bash
pnpm install
vercel link          # the vaultry-snap project
vercel env pull      # writes .env.local, including a development OIDC token
pnpm dev
```

A local run classifies and extracts, but can't save to Vaultry: Vaultry trusts only tokens from this project's production deployment, so local runs and preview deployments stop at Save with a 401 (and show the failure banner). The full path runs only in production, at https://app.vaultry.app/snap.

To try extraction on the sample photos without the app (paid, about a cent per photo):

```bash
pnpm tsx --env-file=.env.local scripts/try-extract.mts evals/photos/*.jpg
```

## Observability

- **Traces:** one trace per run (`WORKFLOW_TRACE_MODE=continuous`), from the request that starts it through each model call, the person's pause and the two calls into Vaultry. Model spans keep model, tokens and timing, never the photo or the proposed fields. `vercel traces search --project vaultry-snap`.
- **Logs:** one JSON line per event, each with the run id: `vercel logs --query snap`.
- **Metrics:** `snap.runs` by outcome, `snap.ai.cost_usd` and `snap.ai.duration_ms` by step and model, `snap.ai.fallback`, `snap.vaultry.duration_ms` by operation and status. `vercel metrics schema snap`.
- **Sign-ins:** every sign-in attempt writes one `snap.login` line (outcome, the optional name, a session id, IP address, browser) and counts toward `snap.logins` by outcome; runs carry the same name and session id, and History shows who ran what. Read the trail with `vercel logs --environment production --since 7d --query snap.login`, or count it with `vercel metrics snap.logins --aggregation count --group-by outcome --since 7d`.
- **Alerts:** a failed production run, an error from Vaultry (a catalog lookup that finds no record is a normal answer, not an error), and AI spend over $2 a day.

## More

- [docs/SUBMISSION.md](docs/SUBMISSION.md): problem, architecture, Vercel choices, rollout plan, measures, risks.
- [docs/deck](docs/deck/index.html): the 10-slide presentation, also as a [PDF](docs/deck/snap-deck.pdf).
- [docs/diagrams](docs/diagrams/README.md): seven diagrams of Vaultry on AWS and Snap on Vercel, from architecture to controls, observability, delivery and the designed sign-in through Vaultry.
- [docs/DECISIONS.md](docs/DECISIONS.md): the deliberate decisions in the order they were made, each with its pull request and what later changed it.
- [docs/PRODUCT-FEEDBACK.md](docs/PRODUCT-FEEDBACK.md): candid notes on Vercel from this build and an earlier one.
- [evals/README.md](evals/README.md): how field accuracy and cost per item are measured.

## License

The code is [MIT](LICENSE). The photos in `public/samples` and `evals/photos` are not covered by it: each is public domain or CC0 in its own right, with its source and license in [evals/photos/SOURCES.md](evals/photos/SOURCES.md).
