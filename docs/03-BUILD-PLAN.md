# 03 · Migration steps and phased build plan

Ordering principle: **the arcade is on a domain you're losing, so it moves first.** Everything
else (golf, focus, odds, forge) is new value and can follow at its own pace.

Each phase ends with something deployed on `victorranu.com` that works on its own.

---

## Step zero (do today, independent of the new site)

- [ ] **Rotate the Turso token** for `wc-db` if any build after commit `9363033` was deployed.
      That build embeds `TURSO_AUTH_TOKEN` in public JavaScript (see `01-AUDIT.md` §1, problem 1).
      `turso db tokens invalidate wc-db`, then update Vercel env vars.
- [ ] **Export existing scores** before access changes:
      `turso db shell wc-db .dump > wc-db-backup.sql` (full backup), and the scores table on its own
      with `turso db shell wc-db "SELECT * FROM scores" > legacy-scores.txt`
      (and from Supabase too, if that project still has older scores).
- [ ] Note the date you lose `bttxenergy.com` so Phase 1 can land before it.
- [ ] Confirm `victorranu.com` is registered and can be pointed at Vercel.

---

## Phase 0 · Foundation (≈1 evening)

- Scaffold `victor-ranu` with Vite 8 + React 19 + TS strict + Tailwind v4 + react-router
  (same versions as world-circuit, so the games compile unchanged).
- `CLAUDE.md` for this repo: stack, the per-app folder rule, "fetch only in `src/api`",
  "credentials only in `api/`", no em dashes in UI copy, American spelling.
- Design tokens (`src/design/tokens.css`), self-hosted fonts, `Shell` with sidebar / top bar /
  tab bar and empty placeholder pages for all six routes.
- New Vercel project → `victorranu.com`. New Turso database `vr-db` via the Vercel Marketplace
  integration (env vars injected server-side only).
- CI: build, lint, test, plus the "no secrets in `dist/`" grep.
- **Done when:** victorranu.com serves the shell with six empty pages on mobile and desktop.

## Phase 1 · Identity, weeks and the arcade (the migration) (≈3–4 evenings)

1. `shared/week.ts` + tests (the four checked dates in `02-ARCHITECTURE.md` §5, plus both
   2027 DST Sundays).
2. `shared/monikers.ts`, migration `0001_identity`, `api/visit.ts`, `VisitorProvider`.
3. Welcome page v1: Week N, countdown to Sunday, moniker + visit count, app cards.
4. **Port the arcade:**
   - copy `world-circuit/src/games/**` → `src/apps/arcade/games/` (no edits expected)
   - copy `feed/**`, `components/score/**`, `LearnMoreModal`, the constitution test
   - replace `src/api/client.ts` + `scores.ts` with fetch wrappers to the new `/api/arcade/*`
   - delete the tag input and the in-memory rate limiter from `PostGameOverlay`
   - add Week / All-time tabs to `Leaderboard`
5. Migration `0002_arcade`, seed `games` from the registry, `plays` / `scores` / `leaderboard`
   functions with the server-side checks.
6. Import the exported legacy scores as `Legacy · TAG` devices, all-time only, Week shown as "Pre".
7. **Cut over:** 301 everything on `bttxenergy.com` to `victorranu.com/arcade` (plus
   `/g/:slug` → `/arcade/g/:slug`) for as long as you control it. Archive the world-circuit repo
   with a README pointer.
- **Done when:** the four games play at victorranu.com/arcade, weekly and all-time boards
  show Week · Moniker · visits · score, and a hand-crafted `curl` with a fake score is rejected.

## Phase 2 · Quick wins: Odds and About (≈1 evening)

- `shared/odds.ts` with a test table (50% ↔ +100, 33.3% ↔ +200, 25% ↔ +300, 60% ↔ −150,
  75% ↔ −300, decimal and "$1 wins" round-trips).
- Odds page with linked inputs. About page with `content/quotes.ts`.
- **Done when:** both pages are live and the odds tests pass.

## Phase 3 · Golf port and upgrade (≈2–3 evenings)

1. Port `calculateTransactions` and the wolf/skins/snake math into `shared/golf/engine.ts`
   **unchanged**, and write golden tests from the current app's outputs first (enter a few
   real past rounds into the old app, record the payouts, assert the new engine matches).
2. Introduce the hole-by-hole `Round` model; totals become derived. Add the "quick totals"
   mode so the old way of entering a round still works in 30 seconds.
3. Snake toggle + owner dropdown from player names; auto 3-putt count when putts are entered.
4. Flagstick module (after rules are confirmed, open question 1).
5. localStorage autosave, "New round" with undo.
- **Done when:** a full 18-hole round on a phone survives a lock/refresh and settles to the
  same numbers as the old app for the same inputs.

## Phase 4 · Scorecard scan (≈2 evenings)

- Camera/file input, client-side resize, `api/golf/scan.ts` with the JSON schema, review grid
  with confidence highlighting, fuzzy name matching, Apply.
- Test with 10 real scorecards (yours, different courses and handwriting). Track how many
  cells needed correction; tune the prompt until it's routinely low.
- **Done when:** photo → reviewed → payouts in under a minute on the course.

## Phase 5 · Focus (Pomodoro) (≈2 evenings)

- Timestamp-based timer, presets (25/5/15, editable), chime, Notification, Wake Lock.
- IndexedDB log + background sync to `focus_sessions` (migration `0003`), infinite scroll,
  inline autosaving notes, daily totals.
- **Done when:** a session completed offline appears in the log, syncs when back online,
  and its note survives clearing site data on a second visit (restored from the server via the
  cookie).

## Phase 6 · Forge: prompt-to-game (≈4–6 evenings, the hardest piece)

1. Write the forge runtime contract (a trimmed constitution: canvas 600×600, `wc.ready`,
   `wc.gameOver`, no network/storage) and the runtime HTML page with its CSP.
2. `SandboxFrame` component + message validation + liveness check. Test it first with a
   hand-written "evil" game that tries `fetch`, `localStorage`, `top.location`, and
   `document.cookie`; every one must fail.
3. `api/forge` with triage → build → static checks → store; streamed status; budget guard.
4. ForgePanel UI, per-game boards for forge games, "Recent creations", hide/promote controls.
5. Promote script that turns a forge game into a registry PR for the existing gates.
- **Done when:** five different prompts from someone who isn't you produce five playable
  games, the evil game is contained, and the monthly cost cap demonstrably blocks generation.

## Phase 7 · Polish

- Weekly champions cron + "Last week's champions" on Welcome.
- Open Graph images for `/arcade/g/:slug` and forge games (one function).
- Lighthouse pass (performance, accessibility: focus rings, reduced motion, contrast).
- Optional: light mode, PWA install for the Pomodoro and Golf pages.

---

## Open questions (answers change the build)

1. **Flagstick rules.** How do you play it? (For example: each player gets par plus handicap
   strokes and the flag is planted where they run out; or a per-hole closest-to-the-pin side
   bet; or something your group invented.) And how does it pay: winner-takes-pot, or pays
   everyone like Skins?
2. **Odds example.** You wrote "33% / 3x payout → +300". 33.3% is +200 (decimal 3.0). +300 is
   25% (decimal 4.0, "$1 wins $3"). Which input do you actually type most: a percentage, a
   decimal multiplier, or "how much $1 wins"? That decides which field is the big one.
3. **Week 1.** Which Sunday is launch? (Plan assumes 2026-12-06, Pacific time.) And should the
   counter be "weeks since launch" (assumed) or week of the year?
4. **Timeline and legacy data.** When does `bttxenergy.com` go away, and is there real score data
   in Turso or Supabase worth carrying into All-time?
5. **Forge visibility and budget.** Should generated games be visible to everyone ("Recent
   creations") or only to the device that made them, and what monthly spend cap feels right?
6. **Wolf on the card.** Does your group write Wolf points on the physical scorecard, or should
   the app track wolf/partner choices per hole and compute points itself?
7. **Visit definition.** 30 minutes of inactivity (assumed) or once per day like Wordle?

---

## Effort summary

| Phase | What ships | Rough size |
| --- | --- | --- |
| 0 | Shell on victorranu.com | 1 evening |
| 1 | Identity, weeks, arcade + boards, domain cutover | 3–4 evenings |
| 2 | Odds, About | 1 evening |
| 3 | Golf port + Snake toggle + persistence | 2–3 evenings |
| 4 | Scorecard scan | 2 evenings |
| 5 | Pomodoro | 2 evenings |
| 6 | Forge | 4–6 evenings |
| 7 | Polish | ongoing |
