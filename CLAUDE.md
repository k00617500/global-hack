# Latch (HackOrbit problem 01)

Static React + TypeScript + Vite app with its data in localStorage, plus one Vercel function (`api/latch.ts`) for the
model router. Keys stay on the server. `main` deploys to Vercel.

## Commands

- `npm run dev`: http://localhost:5173
- `npm test`, `npm run build`
- `npm run verify`: build, tests, then the README status block

## Rules that must never break

1. Order anything new only when every earlier order is confirmed dead, and never after a press has started.
2. Order shop messages by `asOf` (shop time), never by arrival.
3. An index lookup, an acknowledgement or a refused cancel never proves an order is dead.
4. An unclear producer message leads to a question, not an action.

`src/engine` stays pure: no React, no network, no clock reads, no randomness.
A model may suggest what a message means. It never places, cancels or changes an order.
The simulated shop (`engine/simulate.ts`) must not share decision logic with the agents.

## Conventions

- Update `README.md` and `CHANGELOG.md` in the same change as the code. The README status block is generated (`npm run readme`); do not edit it by hand.
- No new runtime dependency without a reason written in `ARCHITECTURE.md`.
- Never commit `.env*` (except `.env.example`). Never prefix a secret with `VITE_`.
- Do not commit or push unless asked.
