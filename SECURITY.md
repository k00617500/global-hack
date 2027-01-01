# Security

## What there is to protect

The app has no accounts, server, database, network requests or stored data. The main risks are a key ending
up in the public repository or bundle, and a compromised dependency.

## Controls in place

- `.env*` is ignored by git (only `.env.example` is committed). The web app reads no environment variable.
- Never give a secret a name starting with `VITE_`: Vite copies those into the public bundle.
- Content Security Policy and other headers are set in `vercel.json`.
- Text typed into the app is rendered by React as text, never as HTML.
- Locally under XAMPP, `.htaccess` denies every project file except `public/` and `dist/`.
- Two runtime dependencies. Run `npm audit` before a release.
- CI actions are pinned to commit hashes and run with read-only permission.
- `.claude/settings.json` adds a hook for Claude Code users: when a session stops it runs
  `scripts/update-readme.mjs`, which runs the tests. Running tests executes project code, so read changes to
  `scripts/`, `tests/` and `vite.config.ts` from others before opening the project in Claude Code.

## If a key leaks

Revoke it at the provider first, then replace it. Removing it from git history does not un-leak it.

## Reporting a problem

Open a GitHub issue without sensitive details, or contact: **[CONTACT EMAIL TO BE PROVIDED]**.

## Claude Code hook

`.claude/settings.json` runs this project's tests when Claude Code stops, to refresh the README. Anyone who opens a clone in Claude Code and trusts it runs that code, so read a pull request before opening it there.
