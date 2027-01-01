# Research notes: zero-cost static web app

Every source below was checked on **2027-01-01**. Keys such as [H1] resolve in "Sources". "(inference)" and "unverified" mark anything a source does not state. This is not legal advice.

## 1. Bryl Lim

Patterns observed in the public static-app projects on one developer's GitHub profile [B1] [B2] and app portfolio [B3].

| Project | Frontend | Persistence | Hosting | APIs / backend | Source |
|---|---|---|---|---|---|
| workout-guide | Astro static gallery + typed npm package | Catalog and assets committed to the repo | GitHub Pages | None described | [B4] |
| elektron | Next.js, React, Three.js | Simulated plant data | Vercel | Optional AI key (pasted by user, stays in browser, or server env); scripted fallback | [B5] |
| kabi-mascot | JavaScript web viewer and editor, static `dist/` | Browser local storage; JSON import/export | unverified | Local dev server only | [B6] |
| egov-agent | Next.js | Encrypted HttpOnly session cookie; redacted audit events in `localStorage` | unverified | Server routes hold credentials; labelled demo fixtures | [B7] |
| barg (counter-example) | React + Vite | SQLite or MySQL | Vercel and shared-hosting examples | Laravel API | [B8] |

Hosting for workout-guide and elektron comes from their public HTTP response headers. Not everything Bryl builds is backend-free.

Patterns that do appear in the work:

1. Content lives as files in the repo, checked by deterministic import and validation scripts; no database [B4].
2. The demo works with no API key through a clearly labelled scripted run; a user may paste their own key [B5].
3. The AI only reads and explains. Every number comes from a separate calculation engine, and it never controls equipment [B5].
4. A proposed fix is tried on a copy of the model, then handed over as a report with its evidence; a 2-minute guided tour starts the demo [B5].
5. The editor autosaves locally, **Reset** rebuilds from source, and the model exports and imports as JSON [B6].
6. Consequential actions wait for an explicit review or confirmation [B7].

Unverified: how Tarsi (described on [B3] as an offline-first budget tracker with on-device AI) stores data.

## 2. Design references (principles, not templates)

What could be fetched:
- **Indus** [D1] redirects to a login wall. The signed-in product was not observed. From the login page's automatically extracted styles (medium confidence): a display face over a plain sans, near-black on white, grey secondary text, pill primary button, 4px base unit.
- **Mistral Vibe** docs [D2] and product page [D3], read as text plus extracted styles (no visual inspection): Inter body, custom headings, monospace for code; off-white ground, near-black text, one orange accent, 1px hairline borders, small radius. The demo shows reasoning collapsed with its duration, tool steps listed with source links, numbered actions, before/after, and a summary with risk, testing and rollback. The agent asks before sensitive actions and can be interrupted [D2].
- **Apple HIG** [D4]–[D9]: fetched. It targets Apple platforms in points; the CSS px values below are our translation.

| Area | Rule for our single-page tool | Basis |
|---|---|---|
| Typography | 16px body, never below 12px (HIG: iOS 17pt default / 11pt minimum, macOS 13/10) | [D4] |
| Typography | Regular, Medium, Semibold only; no Thin or Light | [D4] |
| Typography | One UI sans plus one mono for values and code; tabular numerals (our addition) | [D4] [D3] |
| Hierarchy | Express rank with size, weight and colour; it must survive 200% text zoom | [D4] [D5] |
| Hierarchy | Put the verdict and key result at top-left; align; indent to show subordination | [D6] |
| Hierarchy | Progressive disclosure: assumptions, trace and raw data start collapsed | [D6] [D3] |
| Spacing | 4px scale; group with space or hairlines rather than nested cards (our call) | [D1] [D3] [D6] |
| Spacing | Controls 44x44px on touch (HIG minimum 28); about 12px around bordered, 24px around borderless controls | [D5] |
| Navigation | One short top bar with at most three control groups and exactly one primary action (Run), trailing | [D7] |
| Navigation | Short section titles and anchors; same actions in the same place at every width | [D7] [D6] |
| Adaptive | Columns stack on narrow screens; no feature disappears | [D6] |
| Charts | Line or bar only; keep simple, details on demand; a one-sentence takeaway above each | [D9] |
| Charts | Same colours and marks across related charts; text labels or a data table for assistive tech | [D9] |
| Accessibility | Contrast 4.5:1 for text up to 17pt, 3:1 at 18pt or bold (WCAG AA values Apple cites) | [D5] |
| Accessibility | Never colour alone: add icon, shape or word for pass/warn/fail | [D5] |
| Accessibility | Everything works by keyboard; no system shortcuts overridden; avoid auto-dismissing messages | [D5] |
| Motion | Only to explain state; brief; never the sole signal | [D8] |
| Motion | Do not animate frequent actions; never block input on an animation | [D8] |
| Motion | Honour `prefers-reduced-motion`: fades or nothing instead of movement | [D5] [D8] |
| Trust | Show the steps and their sources; confirm before consequential actions; allow stopping a run | [D2] [D3] |

## 3. Hosting terms (free tiers)

| Host | Commercial client site at $0? | Main quotas | Over the limit | Card needed? | Source |
|---|---|---|---|---|---|
| Cloudflare Workers, static assets only | **Yes** (no non-commercial clause found) | Static requests free and unlimited; 20,000 files, 25 MiB each; builds 3,000 min/month, 1 at a time | Only Worker-script requests are capped (100,000/day) | No | [H1]–[H4], [H7] |
| Cloudflare Pages Free | **Yes**, same agreement | 500 builds/month, 20,000 files, 25 MiB each, 100 domains/project | Static requests stay free | No | [H4]–[H7] |
| Netlify Free | **Yes** (no non-commercial clause; hosting for third parties allowed) | 300 credits/month: production deploy 15, 1 GB bandwidth 20, 10,000 requests 2 | Hard stop: all projects on the account pause; never charged | No (older 2024 blog) | [H8]–[H11] |
| Vercel Hobby | **No**: personal or non-commercial use only | 100 GB transfer, 1M CDN requests, 100 deploys/day, 50 domains/project | Usually wait 30 days; project can be paused (503) | unverified | [H12]–[H15] |
| GitHub Pages | **No** for online business, e-commerce or commercial SaaS | 1 GB site, 100 GB/month soft, 10 builds/hour soft | 429 rate limiting | unverified | [H16] |

**Cloudflare.** The Pages docs now say to start new static sites on Workers [H6]. The agreement forbids collecting card details on a property using free services, and signing up on behalf of a third party, so the client must own the account [H4]. The version effective 2027-01-15 keeps both [H17]. Cloudflare may suspend service. Its plans page pitches Free for non-business-critical hobby projects [H7]; that is positioning, not a contractual ban (inference).

**Netlify.** New public Free projects carry a "Powered by Netlify" badge; one member; new projects start private [H8]. No SLA, the free tier can be withdrawn without notice, company customers license their name and logo for Netlify to list (revocable on 30 days' notice), and content is not used for AI training unless you opt in [H10].

**Vercel.** Terms updated 2026-10-19: Hobby is non-commercial, a Hobby project may be disabled with or without notice, and Hobby content may be used to train AI models and shared with third parties unless you opt out in team settings [H12]. Pro is paid, from $20 per developer seat per month [H13]; the pricing page currently shows a holiday bundle, $10 first month then $25 [H15]. Third parties report Vercel dropped its docs definition of "commercial usage" in late 2026 (unverified) [H18]; the Terms clause still applies.

**GitHub Actions.** Standard hosted runners are free for public repositories; larger runners are billed even there. Private repositories on GitHub Free include $12 of compute a month, and usage is blocked after that without a payment method [H19].

## Decisions this supports

1. Treat the Vercel Hobby deployment as a non-commercial hackathon demo only (our reading of "non-commercial"). Do not hand it to a paying client.
2. Client production: Cloudflare Workers static assets, assets only, in the client's own account, on the client's domain. Netlify Free is the fallback.
3. Keep the build a plain static `dist/` with no host-specific APIs, so switching hosts is a config change.
4. No card or payment fields on a free-hosted site.
5. No backend: versioned JSON in the repo, local autosave with Reset, JSON export/import.
6. A deterministic engine produces all numbers. AI is optional, bring-your-own-key, with a labelled offline fallback. Never put an owner-paid key in the build.
7. Keep repositories public if free CI matters; handover privacy notes must name the host and its training terms.
8. Build the UI from the rules in section 2 with our own visual identity; copy no reference product's brand, type or layout.

## Sources

- [B1] https://github.com/bryllim · [B2] https://github.com/bryllim?tab=repositories&type=source · [B3] https://bryllim.com/projects
- [B4] https://github.com/bryllim/workout-guide · https://bryllim.github.io/workout-guide/
- [B5] https://github.com/bryllim/elektron · https://elektron-eight-sigma.vercel.app
- [B6] https://github.com/bryllim/kabi-mascot · [B7] https://github.com/bryllim/egov-agent · [B8] https://github.com/bryllim/barg
- [D1] https://indus.sarvam.ai/indus · [D2] https://docs.mistral.ai/vibe/code · [D3] https://mistral.ai/products/vibe
- [D4] https://developer.apple.com/design/human-interface-guidelines/typography · [D5] …/accessibility · [D6] …/layout · [D7] …/toolbars · [D8] …/motion · [D9] …/charting-data (same base URL)
- [H1] https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ · [H2] https://developers.cloudflare.com/workers/platform/limits/
- [H3] https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/ · [H4] https://www.cloudflare.com/terms/
- [H5] https://developers.cloudflare.com/pages/platform/limits/ · https://developers.cloudflare.com/pages/functions/pricing/ · [H6] https://developers.cloudflare.com/pages/ · [H7] https://www.cloudflare.com/plans/ · https://pages.cloudflare.com
- [H8] https://www.netlify.com/pricing/ · [H9] https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/
- [H10] https://www.netlify.com/legal/self-serve-subscription-agreement/ · [H11] https://netlify.com/blog/introducing-netlify-free-plan
- [H12] https://vercel.com/legal/terms · [H13] https://vercel.com/docs/plans/hobby · [H14] https://vercel.com/docs/limits/fair-use-guidelines · https://vercel.com/docs/functions/usage-and-pricing
- [H15] https://vercel.com/pricing · [H16] https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- [H17] https://www.cloudflare.com/terms-update/ · [H18] https://convika.com/compare/vercel-hobby-commercial-use
- [H19] https://docs.github.com/en/billing/concepts/product-billing/github-actions
