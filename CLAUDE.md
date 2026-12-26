# CLAUDE.md · Sweet Victoree (sweetvictoree.com)

Victor's personal site: one cohesive web app that brings together World Circuit (arcade + Forge),
Focus (Pomodoro), Golf payout, Poker payout, Odds, and About. No logins. Every device gets a
Bay Area neighborhood name, a visit count, and a place on weekly and all-time leaderboards that
reset every Sunday at midnight Pacific.

## Rules this repo follows

These are Victor's rules for every project. Read them before writing, changing or reviewing code.
They are imported, not copied (U4.4), so edits to them apply here automatically.

@/Users/vranu/Documents/Source/Personal/principles/universal-software-rules.md
@/Users/vranu/Documents/Source/Personal/principles/software-rulebook.md

`/Users/vranu/Documents/Source/Personal/principles/data-engineering-principles.md` (D1 to D10)
applies only to data migrations, import scripts and analytics rollups. Read it before touching
those.

When rules conflict: safe, correct, readable, simple, fast (in that order).

## Read first, every session (U12.1)

1. `HANDOFF.md`: current state and next steps
2. `DECISIONS.md`: numbered decisions. **Where DECISIONS.md and `docs/` disagree, DECISIONS.md wins.**
3. `README.md`, then `docs/02-ARCHITECTURE.md` and `docs/03-BUILD-PLAN.md` as needed

Source apps being merged in (read-only references, never edit them from here):

| Repo | Path | What to take |
| --- | --- | --- |
| world-circuit | `/Users/vranu/Documents/Source/Personal/world-circuit` | games, registry, feed, constitution, score UI |
| payout | `/Users/vranu/Documents/Source/Personal/payout` | wolf/skins/snake math, settlement algorithm |

Porting code from those repos into this one is a migration, not sharing, so U4.4's no-copy rule
does not apply. Record each port in DECISIONS.md with the source repo and commit.

## Stack

Vite + React 19 + TypeScript (strict) + Tailwind v4 + react-router. One Vercel project.
Vercel Functions in `api/`. Turso (libSQL) database. Claude or Gemini API for Forge.
Tests: Vitest + Testing Library. Lint/format: eslint + prettier (U8.2).

## Where things live

| Path | What |
| --- | --- |
| `api/` | Vercel Functions. **The only code that holds DB or AI credentials.** |
| `api/_lib/` | db client, identity, rate limits, Anthropic wrapper |
| `db/migrations/` | numbered, idempotent SQL. Never edit an applied migration. |
| `shared/` | pure TS used by client and server: week math, odds, settlement, golf and poker engines. No I/O, no clock reads (U1.2, U2.2). |
| `src/app/` | shell, router, theme |
| `src/design/` | tokens and the few shared components |
| `src/apps/<app>/` | one folder per app: home, arcade, focus, golf, poker, odds, about |
| `src/api/` | typed fetch wrappers. The only place `fetch()` appears in the client. |
| `tests/` | constitution suite, engine golden tests, week tests |
| `.scratch/` | git-ignored scratch space (U9.6) |

## Hard rules for this repo

1. **Credentials never reach the browser.** `envPrefix` is `VITE_` only. No `TURSO_*` or Anthropic
   key in client code. CI greps `dist/` for `TURSO_` and `sk-ant` and fails the build if found.
2. **Never trust the client with a score, a week number, or a time.** The server computes
   `week_key`, `rank_value`, and validates every score (nonce, elapsed time, bounds, rate limit).
3. **Every week-bound row is stamped with `week_key` at write time.** The Sunday reset is a
   `WHERE` clause, never a delete. Week math lives only in `shared/week.ts`.
4. **Money math lives only in `shared/`.** Golf and poker both settle through one
   `settle()` function. Money is integer cents internally; format at the edge.
5. **Games are pure components.** Contract: `{ onGameOver(result), paused }` and `{ reset() }`,
   600×600 logical board, scaled down only. Adding a game is one folder plus one registry line.
6. **Forge games run only in the sandbox iframe** (`sandbox="allow-scripts"`, no
   `allow-same-origin`, CSP `connect-src 'none'`). Never render generated code in the main document.
7. **Scorecard photos are never stored.** Process in memory, return JSON, discard.
8. **No PII.** IPs are only used as a salted hash for rate limits. Device tokens are stored hashed.
9. **Light theme is the default.** Dark mode is opt-in and remembered per device. Every screen
   must be checked in both themes and at 390px wide before it is called done.
10. **Ask before adding a dependency** (U9.4). Current allowlist: react, react-dom, react-router,
    @libsql/client. Anything else needs a line in DECISIONS.md.

## Commands

```bash
npm run dev        # Vite dev server, practice database. dev:live uses the real one
vercel dev         # app + api functions locally
npm run build      # tsc -b && vite build
npm run lint
npm run test       # vitest: engines, week math, constitution suite
```

## How to work here

- Anything beyond a small fix: write a short plan (files, approach, tests) and wait for Victor's
  approval (U12.2). Exception: during the initial end-to-end build (DEC-012), write the plan to
  `docs/BUILD-LOG.md` and keep going without waiting.
- Ship one phase at a time from `docs/03-BUILD-PLAN.md`, each deployable on its own (R10).
- Verify in the browser preview, not just in tests: both themes, 390px and desktop. Report what
  you ran and what happened, including failures (U7.4, U12.5).
- End every session by updating `HANDOFF.md` (U12.7) and any decision in `DECISIONS.md`.

## Writing style (U13)

American English. Never use em dashes, in code comments, docs, commit messages, or UI copy.
Plain words, short sentences. UI copy has no engineering jargon: say "your best this week",
not "weekly scope personal best".
