# Security

## What there is to protect

One secret: the model key, held by the server. Orders, people and designs are demo data in each visitor's browser.

## Controls in place

- The key is read only in `api/latch.ts` and the development server. It is never in the bundle, a response or an error.
- `/api/latch` answers only same-origin requests with our header, limits size (8,000 characters), rate (12 a minute
  per address, 80 per running copy) and output length, and calls one fixed address. The header check stops other
  websites, not a determined script: **set a spending limit at the model provider**.
- A model returns words. It has no tools, and nothing it says changes an order until a person confirms and the fixed
  rules agree. Facts and questions are marked as data in the prompt.
- Questions carry the orders the asking person can see, with job titles. For a customer that is their own; for the press and the shop it includes
  other customers' orders, plus stock, the press plan and (shop only) sales totals. People's names and PINs are not added.
- PINs are stored as PBKDF2 digests (310,000 rounds, own salt), with a pause after five wrong tries. They separate
  people on a shared screen. The landing page demo opens the demo people without a PIN, and the demo shop owner can
  see every order saved in this browser, including those of profiles made here. Anyone who controls the browser can read or edit its storage, so this is **not** access control.
- QR links carry data anyone could write. Every field is checked before it is shown, and the page says it is a copy.
- Uploads must decode as an image, are redrawn to a smaller size on the device, and never leave it.
- React renders all text as text. The PDF writer escapes strings.
- A strict content security policy and other headers are set in `vercel.json`.
- `.env*` is ignored by git (only `.env.example` is committed). Never name a secret `VITE_`: Vite would publish it.
- Under XAMPP, `.htaccess` denies every project file except `public/` and `dist/`.
- The local OCR tool accepts only same-origin loopback requests, one at a time, up to 6 MB.
- CI actions are pinned to commit hashes and run with read-only permission. Run `npm audit` before a release.

## Before real customers use it

Add real accounts, a server-side database with per-user rules, server-side order decisions, and a shared rate limit.

## If a key leaks

Revoke it at the provider first, then replace it. Removing it from git history does not un-leak it.

## Reporting a problem

Open a GitHub issue without sensitive details, or contact: **[CONTACT EMAIL TO BE PROVIDED]**.

## Claude Code hook

`.claude/settings.json` runs this project's tests when Claude Code stops, to refresh the README. Anyone who opens a clone in Claude Code and trusts it runs that code, so read a pull request before opening it there.
