# Recovery Agent: did the press start?

HackOrbit 2027, problem 01. A theatre has paid for one run of 80 posters. The order was sent, the reply is
missing, the queue is about to close, and the producer now wants navy. This agent tries to honour the change
**without ever letting two runs print**.

- Live: https://global-hack.vercel.app (deployed from `main`).
- It is a simulation. No real order, payment, model or print shop is involved.

## Status

<!-- status:start -->
| Item | Current value |
| --- | --- |
| Version | 0.1.0 |
| Tests | 212 of 212 passing in 8 files |
| Runtime dependencies | react 19.3.1, react-dom 19.3.1 |
| Build and test tools | vite 8.4.6, typescript 7.1.2, vitest 5.1.2 |
<!-- status:end -->

The block above is generated from a real test run by `npm run readme`. CI fails if it is out of date.

## Run

```
npm ci
npm run dev
```

Open http://localhost:5173.

## What to show in 90 seconds

1. **Red started.** Press *Next event* twice. The agent asks for a cancel, then keeps red when the press is confirmed. The old "queued" reply arrives later and is marked ignored. The reorder-at-once agent has paid twice.
2. **Never queued.** The rejection arrives with 40 seconds left. The agent orders navy once, without asking again.
3. **Red queued**, then *Send now* with "Stop, even if we miss the deadline". Nothing is reordered.
4. **Shop silent.** Show where the agent does worse: it can end with no posters, and it says so.

## How it decides

1. Order something new only when every earlier order is confirmed dead.
2. Never order again once a press has started.
3. Judge shop replies by the time they were true, not when they arrived.
4. An empty index, an acknowledgement or a refused cancel proves nothing.
5. Cancel for a colour switch only while there is time to reorder, unless the producer writes "even if we miss the deadline".
6. If the message is unclear, ask and change nothing. Thanks and status questions change nothing either.

More in [ARCHITECTURE.md](ARCHITECTURE.md).

## Check it

```
npm run verify
```

Builds, runs the tests (including 5,000 randomised shops) and refreshes the status block.

## Limits

- The message is read by fixed rules, not by a language model. It acts only on phrases it knows and asks about the rest.
- Delays, the 30-second switch window and the producer's 60-second reply are assumptions.
- The one-run guarantee assumes the shop's final replies are true.
- If the shop never answers, cancelling can cost the only run.

## Documents

[Architecture](ARCHITECTURE.md) · [Deployment](DEPLOYMENT.md) · [Security](SECURITY.md) ·
[Privacy](PRIVACY-POLICY.md) · [Terms](TERMS-OF-SERVICE.md) · [Handover](CLIENT-HANDOVER.md) ·
[Changelog](CHANGELOG.md) · [Research](docs/RESEARCH.md)
