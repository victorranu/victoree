# Sweet Victoree (sweetvictoree.com)

## Purpose

One site for Victor's side projects: the World Circuit arcade (with Forge, a prompt-to-game
builder), a Pomodoro log, Golf and Poker payout calculators, a betting odds converter, and an About
page. No logins: every device gets a Bay Area neighborhood name and a visit count, and the arcade
leaderboards reset every Sunday at midnight Pacific.

**Status:** built and running locally. Not deployed. See `docs/SHOWCASE.md` for a tour and the
deployment checklist.

## Quick start

Needs Node 24 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. That one command runs the pages and the `api/` functions, and creates a
local database in `.data/local.db`. No accounts or keys are needed.

To switch on Forge and scorecard scanning, copy `.env.example` to `.env.local`, add an Anthropic API
key there, and restart. Without a key, both explain that they are off.

## Tests

```bash
npm run test            # rules, golden tests against the old payout app, API, constitution
npm run lint
npm run build && npm run check:secrets
npm run showcase        # plays the whole site in Chrome, about 25 seconds
```

`npm run showcase` needs Google Chrome. It uses its own database and a scripted stand-in for Claude,
so it is free and touches no real data. It also retakes `docs/screenshots/`. Name parts to run only
those: `npm run showcase -- golfRound poker`.

## Inputs and outputs

| In | Out |
| --- | --- |
| Taps, scores, focus notes, game ideas | Rows in the libSQL database (`db/migrations/`) |
| A scorecard photo, sent to the Claude API and never stored | Scores to review before they count |
| Golf rounds, poker games and saved bets | Kept in the browser on that device only |

## Configuration

All settings are server-side and listed in `.env.example`. Locally they are read from `.env.local`
only, never from the shell. None are committed.

| Name | What | If empty |
| --- | --- | --- |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Database | Local file |
| `ANTHROPIC_API_KEY` | Forge and scanning | Both are off |
| `FORGE_MODEL` | The Claude model that writes games: `claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6` or `claude-fable-5-2` | `claude-sonnet-5-6` |
| `AI_MONTHLY_CAP_USD` | Hard monthly AI limit | 10 |
| `IP_HASH_SALT` | Mixed into the IP hash for rate limits | Works, but the hash is easier to guess. Set it before going live. |

## Where things live

| File | What |
| --- | --- |
| `CLAUDE.md` | Rules for coding agents, imports Victor's principles |
| `DECISIONS.md` | Numbered decisions; overrides `docs/` where they differ |
| `HANDOFF.md` | Current state, open questions, next step |
| `src/apps/about/content/about.ts` | The words on the About page. The video is in `public/video.html`. |
| `docs/SHOWCASE.md` | Tour, screenshots, test results, deployment checklist |
| `docs/BUILD-LOG.md` | Plan and progress of the build |
| `docs/KICKOFF-PROMPT.md` | The prompt that starts the build |
| `docs/01-AUDIT.md` | What exists today in `world-circuit` and `payout` |
| `docs/02-ARCHITECTURE.md` | Stack, identity, data model, design of each app |
| `docs/03-BUILD-PLAN.md` | Migration steps and phases |
| `docs/mockups.html` | Page layouts (open in a browser) |
