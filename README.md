# Snap for Vaultry

Snap adds an item to a Vaultry collection from a photo. Take a picture of a coin or a trading card, review the fields it proposes, confirm, and the item lands in Vaultry.

This repo is the first slice of Vaultry on Vercel. It runs beside Vaultry's existing AWS stack and talks to it through one narrow API.

## The customer

[Vaultry](https://vaultry.app) is a live multi-tenant SaaS for collectors, with paying customers and a one-person engineering team. Today it runs entirely on AWS:

- One container on ECS Fargate serves both the API and the React single-page app, behind CloudFront and a WAF.
- Aurora Serverless (Postgres) is the system of record, with row-level security per tenant. Photos live in S3.
- The marketing site is a static Next.js export, pushed to S3 by GitHub Actions.

## The pain

1. **Adding items by hand is the slowest part of onboarding.** A coin has dozens of numismatic fields, and a trading card has its own set. Trials convert when they reach activation, and typing every field is where they stall.
2. **The frontend and the API ship as one unit.** Every UI change is a container build and a rolling deploy. Rollback means redeploying an older image, and no pull request gets a preview.
3. **There is nowhere to try a change except production.** A full AWS staging environment costs too much for a pre-scale SaaS, so it is turned off.

## Where Vercel fits

| Role | What | Phase |
|---|---|---|
| Augment | Snap: a photo goes through AI Gateway and the AI SDK, which propose structured fields. A durable Workflow enriches them, waits for a person to confirm, then creates the item. | 1, this repo |
| Connect | Vaultry's API, database, storage, billing and auth stay on AWS. Snap calls one intake API that verifies Vercel's OIDC token. No shared secret is stored anywhere. | 1, this repo |
| Replace | Move the single-page app and the marketing site to Vercel for per-PR previews, Rolling Releases and instant rollback. The API stays in its container. | 2, design only |

## Ground rules

- **The model never writes to Vaultry.** It proposes field values; a person confirms them; code writes.
- **One demo tenant, made-up data.** Snap can reach only a dedicated Vaultry demo tenant, holding invented coins and trading cards. The intake API is behind a kill switch and stays off outside the review window.
- **Written fresh.** No code is copied from Vaultry's private repositories.

## Status

Work in progress. The demo URL, test login, architecture and write-up will be linked here from `docs/`.
