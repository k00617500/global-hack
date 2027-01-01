# Handover

## What you receive

The source repository, a static website built from it, and these documents.

## Running costs

PHP 0 for the software and static hosting within the host's free limits. A domain is an optional yearly cost.
Commercial use must not stay on Vercel's free plan: see [DEPLOYMENT.md](DEPLOYMENT.md).

## Accounts the owner should hold

| Account | Purpose | Owner |
|---|---|---|
| GitHub | Source code | [OWNER] |
| Hosting (Cloudflare for commercial use) | Serves the site | [OWNER] |
| Mistral (optional) | AI answers; set a spending limit | [OWNER] |
| Domain registrar (optional) | Custom domain | [OWNER] |

Use your own email and two-factor authentication on each. No passwords or keys are handed over in documents.

## Routine upkeep

- Every few months: `npm outdated`, `npm audit`, update, `npm run verify`, deploy.
- There is no server database. Each browser keeps its own demo data, so there is nothing to back up beyond the repository.

## Before going live for real use

- [ ] Add real accounts, a database and server-side order decisions. This version is a demo on each visitor's device.
- [ ] Fill every bracketed placeholder in the privacy notice, terms and security page.
- [ ] Have the privacy notice and terms reviewed.
- [ ] Move commercial hosting off the Vercel free plan.
- [ ] Decide on the domain and who owns it.
