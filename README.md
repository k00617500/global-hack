# Klərvoians

**Change your mind. Print it once.**

HackOrbit 2027, problem 01. A theatre paid for one run of 80 posters. The order was sent, the reply went missing, the
queue is about to close, and now the customer wants navy. Klərvoians tries to honour the change **without ever letting two
runs print**. Around that one decision this repository builds a working demo print shop.

- Live: https://global-hack.vercel.app
- Everything is simulated: people, sales history, payments and presses. Nothing is charged or printed.
- **Sound effects** start with the first interaction. The speaker button in the navigation and the sound option in profile settings share a device preference. Short Web Audio cues cover hover, taps, selections and notices without loading audio files.
- The landing page leads straight to the demo or profile setup. Product previews and ink choices live in the shop.

## Status

<!-- status:start -->
| Item | Current value |
| --- | --- |
| Version | 2.0.0 |
| Tests | 461 of 461 passing in 31 files |
| Runtime dependencies | @fontsource-variable/geist 6.0.2, @fontsource-variable/manrope 6.0.0, gsap 3.15.1, lucide-react 1.98.0, qrcode-generator 2.0.4, react 19.3.1, react-dom 19.3.1, three 0.188.0 |
| Build and test tools | vite 8.4.6, typescript 7.1.2, vitest 5.1.2 |
<!-- status:end -->

The block above is generated from a real test run by `npm run readme`. CI fails if it is out of date.

## Run

```
npm ci
npm run dev
```

Open http://localhost:5173/. Every screen has its own address, so a reload returns to the same place.

## Two-minute tour

1. **Try Klərvoians, right here.** On the landing page press *Order*. The real app opens inside the frame as Mara, a customer.
2. Order a poster, open *How it is handled*, and choose *A person* to run the press. Ask for another ink.
3. Switch the frame to **Theo, press**, open the order, and report *Queued it*, then *Got the cancel request*. No second
   order is sent. Report *Cancelled it* and the replacement goes out at once.
4. Repeat with **Lose the reply** on and *Press started*. Klərvoians does not know, says so, and still refuses to order again.
   *Send the last reply again* then lets the job finish.
5. Switch to **Ines, shop** for sales, forecast, stock, till and press plan. Ask Klərvoians a question.
6. Scroll to **One lost reply** and press *Play*: four strategies face the same shop. Ask for an add-on, such as lamination, and Klərvoians says whether printing can carry on, what it adds and why. Any item can be ordered, not only the samples. Or press *Build your own* and chat through your own order and last-minute revision, and
   *Play* to hear it told while the replay keeps time. *Replay lab* has the full evidence
   and takes your own customer message.

Open two tabs as two different people to watch both sides move together.

**About page:** `#about` says what the app does, what is simulated and how to test both sides live in two tabs.

## What is inside

| For | Modules |
|---|---|
| Customers | Order with a live product mockup, pictures sent in the order or its messages (ink separation, resolution check), live order page with timer, a chat that acts on change requests without ever ordering twice, messages, invoice as PDF, QR code per order, a PDF invoice sent into the order chat when the job is printed, menus in 14 languages |
| The shop | Sales, forecast, order heatmap, product mix, stock with reorder points, till, press plan, press team (shifts, clock in, leave, suggested assignments), team and order messages |
| Press staff | Jobs waiting for a word from the press, next-up queue, press plan, own shift and clock in, stock |
| Everyone: why | How it works (process map), Decisions (each choice priced), What it learned, Research |
| Everyone | Ask Klərvoians, alerts, setup questions that reorder the modules, a personal PIN (starts at 0000), notifications, search (Ctrl+K) |

## Algorithms

| Question | Method | How it is checked |
|---|---|---|
| May another order be sent? | Fixed rules over evidence, sorted by shop time | Randomised shops and random press reports: never two runs |
| What will we sell? | Holt–Winters, grid search | Tested on 28 days it had not seen, against "same as last week". The app shows both errors and uses the better one |
| How long until the press starts? | Kaplan–Meier, which keeps cancelled orders in the count | Compared with a table worked out by hand |
| What should print next? | Tardiness cost with ink washes, then local search | Within 5% of the best possible on 40 random queues, never worse than arrival order |
| When do we reorder? | Safety stock at 95% and economic order quantity | Unit tests |
| How late is too late to cancel? | Q-learning with a safety shield | Never prints twice while practising; its answer matches the engine's 30 seconds |
| Is this message a request? | Letter-group model and a convolutional network, averaged | Held-out phrases: catches 90%, also pauses 47% of small talk |
| Which inks are in this picture? | k-means on pixels | Unit tests |

The 120 days of history are **generated**, not real sales, so the accuracy describes the demo only. We looked for a
public print-shop dataset and did not use one. See [ARCHITECTURE.md](ARCHITECTURE.md).

The message reader is weak on purpose-built tests: it was trained on 1,473 sentences we wrote, in 29 languages. It can
only make Klərvoians stop and ask. Sentiment alone was tried and caught 4% of requests, so it is not used to decide.

## Ask Klərvoians

Order, stock, price and schedule lookups are answered on the device. Other questions go to a model router
(`server/router.ts`): Google Gemini first when a key is set (several keys may be listed with commas), then
Mistral Small for simple questions, Mistral Medium for reasoning, and the other one if the first
fails. **A model never places, cancels or changes an order.** It may suggest what a message
means; a person confirms it, and the fixed rules decide.

To switch it on:

- Locally: run `node scripts/set-key.mjs` and paste your Gemini keys (or edit `.env.local`), then `node scripts/check-ai.mjs`.
- On Vercel: Project → Settings → Environment Variables → `GEMINI_API_KEY` and/or `MISTRAL_API_KEY`, then redeploy.

Without a key the app still works and says that it can only look things up.

Optional, this computer only: reading text from a photo of a note uses PaddleOCR.

```powershell
py -3.12 -m venv .venv
& ./.venv/Scripts/python.exe -m pip install "paddlepaddle==3.3.1" "paddleocr==3.8.0"
```

## How Klərvoians decides

1. Order something new only when every earlier order is confirmed dead.
2. Never order again once a press has started.
3. Judge shop replies by the time they were true, not when they arrived.
4. An empty index, an acknowledgement or a refused cancel proves nothing.
5. If the message is unclear, ask and change nothing.

## Check it

```
npm run verify
```

## Limits

- Data lives in this browser. Two tabs share a shop; two computers do not.
- PINs tell people apart on a shared counter screen. They are not account security.
- The one-run guarantee assumes the shop's final replies are true.
- A QR code shows the order as it was when the code was made, not live.
- If the shop never answers, a cancel can cost the only run. The comparison shows this.

## Documents

[Architecture](ARCHITECTURE.md) · [Deployment](DEPLOYMENT.md) · [Security](SECURITY.md) ·
[Privacy](PRIVACY-POLICY.md) · [Terms](TERMS-OF-SERVICE.md) · [Handover](CLIENT-HANDOVER.md) ·
[Changelog](CHANGELOG.md) · [Research](docs/RESEARCH.md)
