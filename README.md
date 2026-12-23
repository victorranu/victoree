# victorranu.com

## Purpose

One site for Victor's side projects: the World Circuit arcade (with Forge, a prompt-to-game
builder), a Pomodoro log, Golf and Poker payout calculators, a betting odds converter, and an About
page. No logins: every device gets a Bay Area neighborhood name and a visit count, and the arcade
leaderboards reset every Sunday at midnight Pacific.

**Status:** planning. No application code yet. Build starts from `docs/KICKOFF-PROMPT.md`.

## Quick start

Not yet scaffolded. Phase 0 in `docs/03-BUILD-PLAN.md` adds `npm install`, `npm run dev` and
`vercel dev`.

## Tests

Not yet. Phase 0 adds `npm run test` (Vitest).

## Inputs and outputs

To be filled in as phases land: Turso database `vr-db`, Vercel Functions in `api/`, Claude API for
Forge and scorecard scanning.

## Configuration

Environment variables are set in Vercel and pulled locally with `vercel env pull`. None are
committed.

## Where things live

| File | What |
| --- | --- |
| `CLAUDE.md` | Rules for coding agents, imports Victor's principles |
| `DECISIONS.md` | Numbered decisions; overrides `docs/` where they differ |
| `HANDOFF.md` | Current state, open questions, next step |
| `docs/KICKOFF-PROMPT.md` | The prompt that starts the build |
| `docs/01-AUDIT.md` | What exists today in `world-circuit` and `payout` |
| `docs/02-ARCHITECTURE.md` | Stack, identity, data model, design of each app |
| `docs/03-BUILD-PLAN.md` | Migration steps and phases |
| `docs/mockups.html` | Page layouts (open in a browser) |
