# 01 · Audit of the existing repos

Snapshot taken 2026-12-04 from `world-circuit` (HEAD `9363033`, "phase-0 & phase-1") and
`payout` (HEAD `0515381`). This file records what exists today so the migration plan in
`03-BUILD-PLAN.md` can be checked against it.

---

## 1. world-circuit

### Stack

| Layer | What is there |
| --- | --- |
| Framework | React 19.2, TypeScript ~6.0 (strict), Vite 8 |
| Styling | Tailwind v4 via `@tailwindcss/vite`, plus CSS variables in `src/index.css` (`--wc-bg #0f1117`, `--wc-accent #3b82f6`, mono font stack) |
| Routing | react-router 8 (`/`, `/g/:slug`, `/about`, `/diagnostics`, `/u/:handle`) |
| Data | `@libsql/client/web` talking to Turso |
| Tests | Vitest 4 + Testing Library; `tests/constitution.test.ts` (44 lines) |
| CI | GitHub Actions: `npm ci`, build, lint |
| Hosting | Vercel, domain `bttxenergy.com` (going away) |
| Size | ~3,100 lines of TS/TSX in `src`, ~1,750 of which are the four games |

### What is good and worth keeping as is

- **The game registry** (`src/games/registry.ts` + one `definition.ts` per game). One source of
  truth for title, tagline, verb, ending, score spec, formatters, and a lazy `load()`. This is
  the right abstraction and ports over untouched.
- **The component contract** (`GameProps { onGameOver(result), paused }`, `GameHandle { reset() }`,
  fixed 600×600 logical board scaled down by CSS). Games never touch the network or the viewport.
- **`GameResult`** as one object (`score`, `tiebreak?`, `metrics?`, `clicks`, `durationMs`).
- **The `rank_value` trick**: store `score` for desc games and `-score` for asc games, so every
  leaderboard is the same `ORDER BY rank_value DESC` query. Ion Flow (asc, time) and the other
  three (desc) need zero special cases.
- **The constitution** (ten laws, gate list). It is exactly the contract an AI game generator
  needs, so it becomes the system prompt for the new prompt-to-game feature.
- **Mount-only-visible feed** (`GameFrame` with IntersectionObserver, error boundary per game).
- **The layout rules in `CLAUDE.md`** (one game per viewport, board = `min(width, height)`,
  hard cap 600px).

### The four games and how they score

| Game (slug) | Verb | Ending | Primary score | Direction | Tiebreak | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Dendrite Dodge (`dendrite-dodge`) | hold | failure | survival seconds | desc | none | 341 lines, canvas |
| Lithium Plating (`lithium-plating`) | place | timer (60s) | rows cleared, shown as `n × 10` ions | desc | none | 538 lines, Tetris-like |
| The Fast Charger (`fast-charger`) | tap | failure | cells charged to exactly 80.0% | desc | final offset % (asc) | `metrics.cutoff = 1` drives the safety-cutoff message |
| Ion Flow (`electrolyte-flow`) | rotate | completion | seconds to connect − to + | **asc** | none | slug kept as `electrolyte-flow` after the rename; slugs are permanent, keep it |

### Database (Turso / libSQL)

Five numbered migrations exist (`0001_core` … `0005_share`) covering users, Google sessions,
games, scores, play nonces, rate limits, analytics, likes/comments, agent submissions and share
links. Conventions: TEXT UUID ids, unix-second timestamps, JSON in TEXT columns. Only `0001`
and `0002` were meant to be applied so far.

Much of this schema exists to support **Google sign-in and handles**, which the new site drops
in favor of anonymous device identity. Score, nonce, rate-limit and analytics ideas carry
over; users/sessions/handles/likes/comments do not.

### Problems found (ranked)

1. **Critical: the Turso auth token is shipped to the browser.** `vite.config.ts` sets
   `envPrefix: ['VITE_', 'TURSO_']`, and `src/api/client.ts` reads `import.meta.env.TURSO_AUTH_TOKEN`
   and creates the libSQL client in browser code. Vite inlines any env var matching
   `envPrefix` into the public bundle. If a build with a real token was ever deployed, anyone
   could read it from the JS and get full read/write on the database. The repo's own
   `ARCHITECTURE.md` says the token must never reach the browser; phase-1 contradicted it.
   **Action now: rotate the Turso token** (`turso db tokens invalidate wc-db`) if a production
   build went out after commit `9363033`, regardless of what happens to this site.
2. **Scores are written from the client.** `submitScore` computes `rank_value`, spends the
   nonce and inserts the row in the browser, so the nonce/elapsed/bounds checks described in the
   docs do not actually run anywhere. The leaderboard is decorative until this moves server-side.
3. **Rate limiting is a module-level array** in `PostGameOverlay.tsx` that resets on reload.
4. **The documented `/api` folder does not exist yet.** `ARCHITECTURE.md` describes the target
   state; the code is mid-migration.
5. **The planned agent is a nightly PR pipeline**, not on-demand. The new requirement
   ("type a prompt, play it now") needs a different, sandboxed runtime design (see
   `02-ARCHITECTURE.md` §9). The PR pipeline is still the right way to *promote* a generated
   game into the permanent arcade.
6. Minor: leaderboard is all-time only; `README.md` still describes only Dendrite Dodge.

---

## 2. payout

### Stack

| Layer | What is there |
| --- | --- |
| Framework | React 19.2, **plain JavaScript (JSX)**, Vite via `rolldown-vite@7.2.5` override |
| Styling | **Tailwind v3** with PostCSS/autoprefixer, light theme (`bg-slate-100`, white cards, green accents) |
| Routing | none; single screen |
| Data | none; all state in `useState`, **lost on refresh** |
| Tests | none |
| Size | one 395-line `App.jsx` |
| Hosting | Vercel |

### The scoring engine (all in `App.jsx`, inside one `useMemo`)

Inputs are **round totals per player**, not hole-by-hole: `wolfPoints`, `skins`, plus a unit
price, a snake penalty, a total 3-putt count and a snake owner.

- **Wolf ("poker style" buy-in):** `wolfNet = wolfPoints − average(wolfPoints)`. Zero-sum.
- **Skins ("pays everyone"):** `skinsNet = skins × playerCount − totalSkins`. Zero-sum.
- **Money:** `(wolfNet + skinsNet) × unitPrice`.
- **Snake:** `pot = totalThreePutts × snakePenalty`. If an owner is selected and there are ≥ 2
  players, each non-owner receives `floor(pot / (n − 1))` whole dollars and the owner pays
  exactly what was distributed, so the ledger stays at zero. "No Snake" bypasses it.
- **Settlement:** greedy match of largest debtor to largest creditor, rounded to cents with a
  0.01 epsilon. Produces at most `n − 1` transactions. This is a good, correct algorithm and
  should be ported verbatim (with tests).

### What already exists vs. what you asked for

| Asked for | Today |
| --- | --- |
| Wolf, Skins payouts | ✅ working, totals-based |
| Snake | ✅ owner dropdown exists ("No Snake" option acts as an implicit toggle) |
| Snake **toggle** + owner dropdown | partial: needs an explicit on/off switch that hides the section |
| **Flagstick** | ❌ not implemented anywhere; rules need to be defined (see open questions) |
| Hole numbers and par | ❌ no hole model at all |
| Scorecard photo scan | ❌ |
| Survive a refresh on the course | ❌ (no persistence) |

The biggest structural change is moving from **totals** to a **hole-by-hole round model**. The
scanner produces hole-level data, so the engine must accept it; totals become a derived view.

---

## 3. What the two repos have in common

- React 19 + Vite + Tailwind, deployed on Vercel. A single merged app costs nothing in
  tooling terms.
- Different Tailwind majors (v3 vs v4) and JS vs TS. Port payout to **TS + Tailwind v4**;
  it is small enough (395 lines) to rewrite cleanly rather than adapt.
- Opposite visual languages (dark/neon arcade vs. light/green clubhouse). The unified design
  system in `02-ARCHITECTURE.md` §14 resolves this with one dark base and per-app accents.
