# Diagrams

Seven diagrams of Vaultry and Snap. The first shows Vaultry on AWS as it runs today. The next five show what Snap adds and where Vercel fits. The seventh is designed but not built: how Snap would sign people in through Vaultry. Each one has an SVG, shown below, and an HTML page with notes that would crowd the figure. Open an HTML file in a browser for the full version.

They were drawn with [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT) in its Graphite style, set by [`.diagram-design`](../../.diagram-design) at the repo root. Every label was checked against the code in this repo or in Vaultry's app and infra repos.

## 1. Vaultry on AWS today

![Vaultry on AWS today](01-vaultry-on-aws.svg)

The system of record, which Snap leaves alone. One Bun container serves the API and the web app behind CloudFront, AWS WAF and a load balancer that only CloudFront can reach. Aurora is highlighted because tenant isolation is the property everything else protects: request-path queries built by Drizzle ORM with bound parameters, a `tenant_id` filter in the code, and row-level security in Postgres behind both. The accounts come from Landing Zone Accelerator. DNS is on Cloudflare. [HTML version](01-vaultry-on-aws.html)

## 2. Snap: where Vercel fits

![Snap: where Vercel fits](02-snap-overview.svg)

Two paths cross between Vercel and AWS, and both go through Vaultry's own CloudFront and WAF. People reach Snap at `app.vaultry.app/snap`. Snap calls one intake API with a Vercel OIDC token. A direct visit to the `vercel.app` address is redirected back to `/snap`. [HTML version](02-snap-overview.html)

## 3. One photo, end to end

![One photo, end to end](03-one-run.svg)

A single run as a sequence. The run pauses with no compute while it waits for the person. The create step uses the run id as its idempotency key, so a retry after a lost reply returns the same item instead of creating a second one. [HTML version](03-one-run.html)

## 4. Where each control sits

![Where each control sits](04-trust-boundary.svg)

Each control, grouped by where it is enforced: Snap, Vaultry's edge, the intake API, and a CI test. Each cell gives the status code the control returns when it fails. The HTML version adds the exceptions, the gaps that remain, and smaller controls left out of the figure. [HTML version](04-trust-boundary.html)

## 5. Where each signal lands

![Where each signal lands](05-observability.svg)

Snap's traces, logs and metrics on Vercel. Each run is one trace. Prompts and photos are never recorded on spans. Every log line carries the run id. Vaultry's own CloudWatch and Sentry stay on AWS, so an incident that crosses the boundary means looking in both places. [HTML version](05-observability.html)

## 6. How a change reaches production

![How a change reaches production](06-delivery-path.svg)

How a change ships in each repo. Snap gets a preview deployment and six required checks on every pull request, then a 10% canary with Rolling Releases that a person approves or aborts, and instant rollback. Vaultry's app and infra repos ship through CI with rolling ECS deploys, fast but with no UI preview. Snap shows how to close that gap without standing cost; see the [write-up](../SUBMISSION.md). [HTML version](06-delivery-path.html)

## 7. Signing in to Snap through Vaultry

![Signing in to Snap through Vaultry](07-sign-in-through-vaultry.svg)

Designed, not built: ADR-026 in Vaultry's repo. Today Snap has its own shared login and writes as one demo user. In this design a person goes from Snap to Vaultry's own sign-in, and Vaultry hands Snap a one-time code good for 60 seconds. Snap redeems it server to server with its Vercel OIDC token and gets a 30-minute grant signed by Vaultry. After that, every intake call carries both: the token says Snap is calling, the grant says on whose behalf, and the tenant comes only from the grant. Vaultry's session cookie never leaves Vaultry. [HTML version](07-sign-in-through-vaultry.html)
