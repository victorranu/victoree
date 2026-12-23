# Build log

The plan and progress of the end-to-end build (DEC-012). Rules cited as U, D, R from the principles.

## Plan (2026-12-22)

**Design direction.** White page, near-black type, hairlines instead of boxes, one big number per
screen: the week, the score, the clock, the odds, the money. System type (no font files to load),
tabular figures everywhere a number changes. Each app has one accent used sparingly. Game boards
stay dark in both themes, framed like a screen.

**Navigation.** Phone: five tabs (Home, Arcade, Golf, Poker, Focus). Odds and About are one tap from
Home and one tap from the neighborhood chip, which also holds the theme switch. Desktop: one top bar.

**Phases**

| Phase | What | Proof |
| --- | --- | --- |
| 0 | Scaffold, lint, CI, secret scan, one-command local server | build, lint |
| 1 | `shared/`: week, settle, golf, poker, odds, arcade limits, forge rules | unit and golden tests |
| 2 | Database and `api/` | tests against a real local database file |
| 3 | Shell, Welcome, Odds, About | browser |
| 4 | Arcade boards, Forge and its sandbox | browser, hostile game test |
| 5 | Golf with scan review, Poker | golden tests, browser |
| 6 | Focus with offline sync | tests, browser offline |
| 7 | Showcase, docs, deployment checklist | screenshots |

**Data model changes from `docs/02-ARCHITECTURE.md`.** `week_no` becomes `week_key` (DEC-004). No
`legacy` origin (DEC-005). No `games` table: score limits live once, in `shared/arcade.ts` (R4). No
`weekly_champions` table or Sunday job: last week's winners are a query on `bests`. AI cost goes in
its own `ai_usage` table so failed and scan calls count toward the cap. No `golf_rounds` table: rounds
and poker games stay on the device.

**Tests.** Pure logic with Vitest. API handlers called directly against a temporary database file.
Golden tests run the original payout code beside the port. A browser script walks every page in both
themes and two sizes, attacks the sandbox, and takes the showcase screenshots.

## Progress

**2026-12-22, all phases built.**

- Phases 0 to 2: `shared/` and `api/` with tests. The golf port matches the original code to the cent on
  3,000 random rounds.
- Phases 3 to 6: every page. Checked in light and dark, at 390px and 1280px.
- Phase 7: `npm run showcase` plays the site in Chrome. Real problems it found, now fixed:
  - Reloading with no signal failed after the first visit, because the page itself was never saved.
  - Saved script files were not found offline, because of a `Vary` header.
  - The chosen tab was almost invisible in dark mode.
- Not built: automatic retry when a finished Forge game fails to start, share pictures for each game,
  and a script to promote a Forge game to the main arcade.
