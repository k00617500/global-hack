# Deployment

## Build

```
npm ci
npm run verify
```

The site is the `dist/` folder, plus one optional function in `api/`.

| Variable | Where | Needed for |
|---|---|---|
| `MISTRAL_API_KEY` | `.env.local`, Vercel project settings | Ask Latch answers from a model |

Without it the app runs and Ask Latch answers only from records. Redeploy after changing a variable. Before
adding the key, set a spending limit at Mistral and a rate limit rule for `/api/latch` in Vercel's Firewall.

## Hackathon demo: Vercel

The Vercel project is connected to this repository. A push to `main` builds and deploys. Settings come from
`vercel.json` (framework, output folder, security headers).

- Vercel's Hobby plan is for personal, non-commercial use. Treating a hackathon demo as non-commercial is our
  reading of that term.
- Hobby content may be used by Vercel for AI training unless the team opts out in its settings.

## A client's commercial site: Cloudflare

Do not hand a paying client a Hobby deployment. Use Cloudflare Workers static assets, in an account the
**client** creates and owns (Cloudflare's terms do not allow signing up on someone else's behalf).

1. The client creates a Cloudflare account and invites you.
2. Build with `npm run build`.
3. Create a Worker with static assets only, with `dist` as the assets directory.
4. Add the client's domain in the Worker's settings.
5. The `api/` function is written for Vercel. Either leave it out, or wrap the same `fetch` handler in the Worker.
6. Copy the security headers from `vercel.json` into a `public/_headers` file, since `vercel.json` only works on Vercel.

Sources and quotas are in [docs/RESEARCH.md](docs/RESEARCH.md). Terms change: check them again before delivery.

## Domain, DNS and HTTPS

- Buy a domain only with the owner's approval, and register it in the owner's name.
- Point it at the host using the records the host shows when you add the domain.
- Both hosts issue HTTPS certificates automatically once DNS resolves.

## Local preview under XAMPP

`npm run build`, then open `http://localhost/global-hack/dist/`. Apache rules deny everything in the project
except `public/` and `dist/`, so keys and source are not served.

## Rollback

In the host's dashboard, promote the previous deployment. Or revert the commit and push.
