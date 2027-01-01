# Architecture

## Decision

A single static web app. No server, database, API, model call or key.

| Question | Answer |
|---|---|
| What was selected | React + TypeScript + Vite, built to static files. All logic runs in the browser. |
| Why | The problem is about what an agent may conclude from a handful of messages. That is a small, deterministic state machine that needs no server and no model, and that a reviewer can read and test. |
| Expected monthly cost | PHP 0 |
| Possible hidden costs | A domain name if wanted. A paid Vercel plan if the site is used commercially (see below). |
| Scalability limits | Static files on a CDN. The limit is the host's free bandwidth quota, not the app. |
| Data persistence | None. The chosen scenario is kept in the address bar (`#started`). Reload resets everything else. |
| Deployment | `npm run build`, serve `dist/`. See [DEPLOYMENT.md](DEPLOYMENT.md). |
| Exit strategy | `dist/` is plain HTML, CSS and JavaScript. Served from the root of any static host it needs no code change (the 404 page and preview image use root or absolute addresses). |

## Shape

```
producer message ─┐
shop messages ────┼─► log ─► viewOrders ─► decide(log, now) ─► actions + headline + promise + risk
index lookups ────┘                                   │
                                                      └─► simulated shop (ground truth, separate code)
```

| Path | Responsibility |
|---|---|
| `src/engine/orders.ts` | What the log proves about each order. Does not depend on arrival order. |
| `src/engine/interpret.ts` | Reads each message with fixed rules against what was already agreed. It acts only if every part is a listed phrase; anything else is "unclear" and leads to a question. Thanks and status questions change nothing. |
| `src/engine/mandate.ts` | The newest instruction wins. |
| `src/engine/policy.ts` | Hard limits first, then the producer's wish, then the time window. |
| `src/engine/simulate.ts` | The shop. It decides what really happens and shares no decision code with the agents. |
| `src/engine/baselines.ts` | The two simpler agents used for comparison. |
| `src/engine/score.ts` | Runs all three agents and counts results. It may read the producer's message; the shop may not. |
| `src/components`, `src/App.tsx` | Display only. |

## Safety rules and what they assume

A new order is sent only when every earlier order is confirmed dead, and never after a press has started.
So at most one order can ever be able to print.

This assumes the shop's final replies ("started", "rejected", "cancelled") are true. If a shop says
"rejected" and prints anyway, no agent can protect the budget.

## The time window

A cancel is sent for a colour switch only if at least 30 seconds remain: 25 seconds for the shop's answer and
5 to reorder. Both numbers are our assumptions, not facts from the brief. They are in `DEFAULT_TIMING`. A producer who
writes "even if we miss the deadline" overrides the window: the cancel is then sent while the queue is open.

## Why not minimax regret

A cost table over "what might be true" was considered. With the states written correctly it either always
leaves red in place or cannot decide, and with the usual shortcut it picks cancel-and-reorder, which can
print twice. Explicit hard limits plus a time window are simpler and can be checked.

## Dependencies

Runtime: `react`, `react-dom`. Build and test only: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`,
React types. No UI library, state-machine library or animation library: one page with native controls does
not need them.

## Known limits

- The message reader knows a small set of English phrasings. Many ordinary sentences therefore get a question, which costs time. The reading is shown beside the message.
- The shop, its delays and the producer's 60-second reply are invented for the simulation.
- The agent does not resend a cancel that may have been lost. It sends a second one only when the shop lists the order
  as queued again after the first.
- No scripted shop refuses a cancel or contradicts itself, so the demo does not show those cases. Tests cover them.
- With a shop that never answers, cancelling can leave no posters. The comparison shows this.
