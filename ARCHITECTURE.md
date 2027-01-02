# Architecture

## Decision

A static React app with its data in the browser, plus one small serverless function for the AI router.

| Question | Answer |
|---|---|
| What was selected | React + TypeScript + Vite on static hosting. One Vercel function, `api/latch.ts`. |
| Why | What Klərvoians may conclude is a small deterministic state machine that a reviewer can read and test. A demo shop needs no database, and keeping data on the device means there is none to leak. The function exists only because a model key must never reach a browser. |
| Expected monthly cost | PHP 0 on free tiers |
| Possible hidden costs | Gemini or Mistral usage beyond their free allowances: set a spending limit at each. A paid Vercel plan for commercial use. A domain. |
| Scalability limits | Static files scale with the host. Each browser is its own shop. The function's rate limit is counted per running copy, so it slows abuse but is not a hard cap. |
| Data persistence | `localStorage` (`latch.shop.v2`, `latch.pins.v1`), the signed-in person per tab in `sessionStorage`. |
| Exit strategy | `dist/` runs on any static host without the AI. The function uses the standard `Request`/`Response` API. |

## Shape

```
people ─► shop/store.ts (what was done, and when) ─► localStorage ─► every open tab
                     │
                     ▼
         shop/run.ts replays it through engine/live.ts ─► stage, decision, evidence, timer
                     │
   analytics/* ◄─────┴─────► modules/* (customer, shop, press)
                                  │ question
                                  ▼
            shop/assist.ts on the device ─► api/latch.ts ─► server/router.ts ─► Gemini, then Mistral
```

A live order stores only its settings and what people did. Each tab replays those facts through the same engine, so
the customer, the shop and the press cannot disagree, and no screen needs its own copy of the state.

| Path | Responsibility |
|---|---|
| `src/engine/orders.ts`, `interpret.ts`, `mandate.ts`, `policy.ts` | What the log proves, what the message means, which instruction wins, what may be done. |
| `src/engine/live.ts`, `operation.ts`, `provider.ts` | The same rules for any order, with a press run by the simulation or by a person. |
| `src/engine/simulate.ts` | The challenge's shop. Shares no decision code with the agents. |
| `src/engine/baselines.ts`, `score.ts` | Simpler strategies and the count of results. |
| `src/shop` | Data, catalogue, people, PINs, QR tickets, invoices, on-device answers. |
| `src/analytics` | Forecast, survival, schedule, stock, ink separation. Pure functions. |
| `src/ui` | Controls, charts, product mockups, motion, theme. |
| `src/modules`, `src/pages` | The signed-in app, and the landing, sign-in, ticket and replay pages. |
| `server/router.ts`, `api/latch.ts` | Model choice and fallback, and the public endpoint. `scripts/latch-assist.ts` serves the same router in development. |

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

## Retrieval and the agent step

The scenario chat sends the few notes that match a message (`shop/knowledge.ts`, ranked by how rare each shared word
is). There are under thirty notes, so a word index in the browser does the job without an embedding service or a new
dependency. The model may name one of three tools; `shop/agent.ts` runs it from the app's own rules and asks once more.
Tools only read or simulate, and their arguments are checked like everything else a model returns.

## Data modelling

`src/shop/seed.ts` generates 120 days of orders from a fixed seed: weekday demand, a slow trend, noise, opening
hours, product mix, press waits and cancellations. The forecast is trained in the browser on the daily totals. For each
of the last four weeks it retrains on the days before and predicts that week, so the error shown is out of sample. If
copying last week does better, the app uses that and says so.

No Kaggle set is used. A general retail dataset would describe another business and need a licence check, and a
pretrained model would hide what the numbers rest on. With real orders in the same shape, the same code retrains.

None of these estimates reaches the safety rules. "62% have started by now" is information for people, never proof.

## Dependencies

| Package | Why |
|---|---|
| `react`, `react-dom` | The interface. |
| `gsap` | Page and demo-frame transitions, and the movement of the product mockups. |
| `three` | The product preview people turn by hand, lit like a studio shot. Loaded only when a preview is on screen. |
| `lucide-react` | One consistent icon set, drawn as inline SVG, so the content security policy needs no exception. Only the icons used are bundled. |
| `qrcode-generator` | QR codes with error level H. No dependencies of its own. Writing Reed–Solomon by hand is a bug risk. |
| `@fontsource-variable/manrope`, `@fontsource-variable/geist` | Fonts served from our own origin, so no font host sees visitors. |

Controls, charts, the PDF writer and the gradient shaders are written here, because each is small and a library would
add weight or break the content security policy. Radix tabs were removed once nothing used them.

## Learned parts

Nothing learned can order, cancel or change anything.

- `src/analytics/learn.ts` trains a tabular Q-learner in the browser on a small model of the press. A shield removes
  actions that could print twice before the learner sees them. Its result is the `SLACK` constant, committed and tested.
- `training/train.py` trains the two message readers from `training/phrases.txt` and writes `src/data/reader.ts`.
  `src/shop/reader.ts` runs them on the device, and a test checks it reads the same as Python did.
- `src/analytics/decide.ts` prices each choice for people to read. The engine never imports it.

## Known limits

- Orders and messages live in one browser's storage. Notifications reach other tabs, not other devices.
- The trained reader pauses nearly half of small talk it has not seen, when the plain rules do not recognise it first.
- Languages outside the 29 in the training file are untested, and none was checked with a native speaker.

- Order chat (`src/shop/chat.ts`) acts by itself only on the fixed phrases. Other wording with an ink or “stop” in it is offered back for a yes; while another order may follow, everything but recognised small talk is asked about. Whenever Klərvoians has to ask, new orders are held first, so an older instruction cannot run while the question is open. On a fresh order the chat knows many ways of taking it back, not all of them.
- The message reader knows a small set of English phrasings. Many ordinary sentences therefore get a question, which costs time. The reading is shown beside the message.
- The shop, its delays and the producer's 60-second reply are invented for the simulation.
- The agent does not resend a cancel that may have been lost. It sends a second one only when the shop lists the order
  as queued again after the first.
- No scripted shop refuses a cancel or contradicts itself, so the demo does not show those cases. Tests cover them.
- With a shop that never answers, cancelling can leave no posters. The comparison shows this.
