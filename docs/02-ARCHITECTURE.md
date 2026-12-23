# 02 · Architecture for victorranu.com

## 1. The recommendation in one paragraph

Build **one** Vite + React 19 + TypeScript + Tailwind v4 single-page app with react-router,
deployed as **one Vercel project** on `victorranu.com`. Vercel Functions under `/api` are the
only code that talks to **Turso (libSQL)** and the only code that holds the Anthropic API key.
Every visitor is identified by an anonymous **device token** (HttpOnly cookie plus a
localStorage mirror) that maps to an integer `device_id` and a Bay Area neighborhood moniker.
Weeks are numbered from a fixed launch Sunday in Pacific time and **every row is stamped with
its `week_no` at write time**, so the "Sunday midnight reset" is a property of the query, not a
job that deletes data. Each app lives in its own folder under `src/apps/` and is code-split by
route, so the arcade's canvas games never load on the Odds page.

This is the direction `world-circuit` was already heading (same stack, same host, same DB), so
the arcade ports with almost no rewrite; payout is small enough to port to TS in an afternoon.

### Alternatives considered

| Option | Why not |
| --- | --- |
| Next.js (App Router) | Both repos are Vite SPAs; nothing here needs SSR except link previews, which one Vercel function handles. Next would mean re-learning routing, server components and caching rules to gain nothing visible. |
| Astro with React islands | Great for content sites; this site is mostly interactive apps with shared client state (identity, timer). Islands add friction for that. |
| Keep separate apps behind subpaths (multi-zone) | Two builds, two design systems, duplicated identity code. The point of the project is one cohesive site. |
| Supabase instead of Turso | `world-circuit` deliberately moved off Supabase (pausing free projects). Turso doesn't sleep and the migrations already exist. Keep it. |

---

## 2. Folder layout

```
victor-ranu/
├─ CLAUDE.md                     rules for agents (written in Phase 0)
├─ docs/                         this plan + mockups.html
├─ api/                          Vercel Functions: the ONLY place with DB / AI credentials
│  ├─ _lib/
│  │  ├─ db.ts                   createClient from @libsql/client/web (server env only)
│  │  ├─ identity.ts             read cookie/header token → device row; issue new devices
│  │  ├─ ratelimit.ts            fixed-window counters in rate_limits
│  │  ├─ anthropic.ts            thin fetch wrapper, budget guard, model ids in one place
│  │  └─ json.ts                 request validation helpers
│  ├─ visit.ts                   POST: identify/create device, count the visit, return week
│  ├─ arcade/
│  │  ├─ plays.ts                POST: start a run → { playId, nonce }
│  │  ├─ scores.ts               POST: submit (nonce + bounds + elapsed checks)
│  │  └─ leaderboard.ts          GET ?game=&scope=week|all
│  ├─ forge/
│  │  ├─ index.ts                POST: prompt → generated game (streamed status)
│  │  └─ [id].ts                 GET: fetch a generated game's code + meta
│  ├─ focus/sessions.ts          GET (cursor) / POST / PATCH note
│  ├─ golf/scan.ts               POST: image → structured scorecard JSON
│  └─ cron/weekly.ts             Sunday snapshot of weekly champions (optional)
├─ db/migrations/                0001_identity … 0005_golf (see §6)
├─ shared/                       pure TS used by BOTH client and api, fully unit tested
│  ├─ week.ts                    weekNumber(date), weekBounds(n)
│  ├─ monikers.ts                the neighborhood list
│  ├─ odds.ts                    every odds conversion
│  └─ golf/engine.ts             wolf, skins, snake, flagstick, settlement
├─ src/
│  ├─ main.tsx, router.tsx
│  ├─ app/Shell.tsx              sidebar (desktop) / top bar + tab bar (mobile)
│  ├─ identity/                  VisitorProvider, useVisitor()
│  ├─ design/                    tokens.css, Card, Chip, Tabs, Stat, Sheet, Toggle
│  ├─ api/                       typed fetch wrappers: the only place fetch() appears
│  └─ apps/
│     ├─ home/                   Welcome page
│     ├─ arcade/
│     │  ├─ games/               ← copied verbatim from world-circuit/src/games
│     │  ├─ feed/                ← Feed, GameCard, GameFrame, order.ts
│     │  ├─ score/               PostGameOverlay, Leaderboard (Week | All-time tabs)
│     │  └─ forge/               ForgePanel, SandboxFrame, forge runtime (see §9)
│     ├─ focus/                  Pomodoro timer + session log
│     ├─ golf/                   round setup, hole grid, scan flow, payouts
│     ├─ odds/                   betting calculator
│     └─ about/                  bio + content/quotes.ts
└─ tests/                        constitution suite, engine tests, week tests
```

`shared/` is the important addition: the week math, odds math and golf engine are pure
functions that must give the **same answer in the browser and on the server**. One copy, tested
once.

---

## 3. Routes

| Route | Page | Notes |
| --- | --- | --- |
| `/` | Welcome | Week N, your moniker + visit count, app cards, this week's arcade top 3 |
| `/arcade` | World Circuit feed | vertical snap-scroll, one game per viewport |
| `/arcade/g/:slug` | feed with that game first | share URL (replaces `/g/:slug`) |
| `/arcade/leaderboard` | Weekly / All-time boards | also shown inside the post-game overlay |
| `/arcade/forge` | prompt-to-game | sheet over the feed on mobile |
| `/arcade/forge/:id` | a generated game | shareable |
| `/focus` | Pomodoro | timer + infinite log |
| `/golf` | Payout calculator | round persists locally |
| `/odds` | Betting calculator | |
| `/about` | About + Life Wisdom | |

Redirects (in `vercel.json`): `/g/:slug → /arcade/g/:slug`, `/about-us → /about`. On the old
`bttxenergy.com` and payout Vercel projects, add a catch-all 301 to the matching new path for as
long as you still control them.

---

## 4. Identity: the Wordle-style device model

### Goals

No logins, no PII, a stable friendly name per device, a visit count, and resistance to the most
common way localStorage identities die (Safari).

### How a device is recognized

```
first visit                                  returning visit
───────────                                  ───────────────
POST /api/visit  (no token)                  POST /api/visit  (cookie vr_dt=…  and/or  X-VR-Device: …)
  → INSERT devices (id INTEGER, token_hash,    → SELECT device by sha256(token)
       moniker)                                 → if last_seen_at < now − 30 min: visit_count += 1
  → Set-Cookie: vr_dt=<token>; HttpOnly;         and INSERT visits(device_id, week_no)
       Secure; SameSite=Lax; Max-Age=400d       → refresh cookie Max-Age
  ← { moniker, visitCount: 1, weekNo,          ← { moniker, visitCount, weekVisits, weekNo,
      token }                                      weekEndsAt }
client stores token in localStorage (mirror)
```

- **The token** is 128 random bits (base64url, 22 chars) generated on the server. Only its
  SHA-256 hash is stored, so a DB leak doesn't let anyone impersonate a device.
- **Why both a cookie and localStorage:** Safari's tracking prevention deletes script-written
  storage (localStorage, IndexedDB) for sites the user hasn't interacted with in 7 days. A
  weekly-cadence site sits right on that edge. A first-party **HttpOnly cookie set by the
  server's own response** is not subject to that 7-day cap. The localStorage copy recovers the
  identity if cookies are cleared but storage isn't. Whichever arrives is accepted; the server
  re-sets both.
- **What counts as a visit:** a request after **30 minutes of inactivity**. Reloading or
  hopping between pages doesn't inflate the count; coming back after lunch does. (Alternative:
  one visit per Pacific calendar day, closer to Wordle. One constant to change.)
- **Bots:** only count a visit when the request comes from the client-side `POST` (crawlers
  don't run it), and cap new device creation per IP hash per hour in `rate_limits`.
- **Private browsing / new phone** = new neighborhood. That's the honest Wordle trade-off and
  matches what you described.

### Moniker assignment

`shared/monikers.ts` holds ~60 Bay Area neighborhoods (Irvington, Mission, Centerville, SoMa,
Marina, Niles, Warm Springs, Noe Valley, Dogpatch, Rockridge, Temescal, Fruitvale, Jack
London, Willow Glen, Japantown, Alameda West End, …).

On creation the server picks the **least-used base name at random** among ties, then appends a
number only when the name is already taken: `Mission`, then `Mission 2`, `Mission 3`. The
full moniker is stored in `devices.moniker` with a UNIQUE constraint, so it never changes for
that device and never collides. With 60 names, the first 60 visitors get clean names; at 6,000
devices the longest suffix is about 100. Monikers never change once assigned, so a leaderboard
row from Week 3 still says the same name in Week 40.

---

## 5. Week number and the Sunday-midnight "reset"

### Definition

- **Time zone:** `America/Los_Angeles` (Bay Area theme, and it's your week).
- **Week 1** starts at 00:00 Pacific on the launch Sunday, `WEEK_ONE = 2026-12-06` in
  `shared/week.ts` (change it to the real launch Sunday before going live).
- `weekNumber(now) = floor((pacificDayIndex(now) − pacificDayIndex(WEEK_ONE)) / 7) + 1`

`pacificDayIndex` converts the instant to a Pacific **calendar date** with
`Intl.DateTimeFormat(…, { timeZone: 'America/Los_Angeles' })` and then to days since epoch with
`Date.UTC(y, m − 1, d) / 86_400_000`. Working in calendar dates, not milliseconds, means the
two DST transitions (each a Sunday at 2am, the same day the week flips) can't put a score in
the wrong week. Checked values: Sat 2026-12-12 → Week 1, Sun 2026-12-13 → Week 2,
Sun 2027-01-03 → Week 5, Sun 2027-03-14 (DST day) → Week 15.

The week number keeps counting forever; it does not restart in January. (If you'd rather show
ISO week-of-year, it's a display change only; storage stays the same.)

### Reset = stamp, don't delete

| Thing that "resets" | How |
| --- | --- |
| Weekly leaderboard | every score row stores `week_no`; the weekly board is `WHERE week_no = :current` |
| Visits this week | `visits` rows store `week_no`; count where it matches |
| Week Number on Welcome | computed from the clock, client and server agree because both use `shared/week.ts` |

Nothing runs at midnight, nothing can fail at midnight, and every past week stays queryable
("Week 7 champion"). **The server always computes `week_no`**; the client's clock is never
trusted.

### Optional Sunday job

`/api/cron/weekly` snapshots the previous week's top 3 per game into `weekly_champions` for a
"Last week's champions" strip on Welcome. Vercel Cron schedules are UTC, so use
`5 8 * * 0` (08:05 UTC Sunday = 00:05 PST or 01:05 PDT, after midnight either way). The job is
idempotent (`INSERT OR IGNORE` keyed on week + game + place), so a retry or double-fire is harmless.

---

## 6. Data model

Conventions: `INTEGER PRIMARY KEY` for internal ids, unix-second timestamps, JSON in TEXT,
idempotent migrations (`IF NOT EXISTS`). Constraints that might still move are enforced in the
API, not with `CHECK` (SQLite has to rebuild a table to change one).

```sql
-- 0001_identity.sql
CREATE TABLE IF NOT EXISTS devices (
  id            INTEGER PRIMARY KEY,           -- rowid alias, 64-bit
  token_hash    BLOB    NOT NULL UNIQUE,       -- sha256(token); token itself never stored
  moniker       TEXT    NOT NULL UNIQUE,       -- "Mission 2"
  moniker_base  TEXT    NOT NULL,              -- "Mission" (for least-used picking)
  visit_count   INTEGER NOT NULL DEFAULT 1,
  first_week    INTEGER NOT NULL,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  last_seen_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_devices_base ON devices(moniker_base);

CREATE TABLE IF NOT EXISTS visits (
  id         INTEGER PRIMARY KEY,
  device_id  INTEGER NOT NULL REFERENCES devices(id),
  week_no    INTEGER NOT NULL,
  at         INTEGER NOT NULL DEFAULT (unixepoch()),
  path       TEXT                                   -- landing page, for "which apps get used"
);
CREATE INDEX IF NOT EXISTS idx_visits_week ON visits(week_no, device_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key        TEXT    NOT NULL,                     -- "newdev:<iphash>", "forge:<device>"
  window     INTEGER NOT NULL,                     -- window start, unix seconds
  count      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window)
) WITHOUT ROWID;

-- 0002_arcade.sql
CREATE TABLE IF NOT EXISTS games (               -- mirrors the code registry, seeded on deploy
  id              TEXT PRIMARY KEY,               -- permanent slug: 'dendrite-dodge'
  title           TEXT NOT NULL,
  direction       TEXT NOT NULL,                  -- 'asc' | 'desc'
  score_min       REAL NOT NULL,
  score_max       REAL NOT NULL,
  min_duration_ms INTEGER NOT NULL,
  origin          TEXT NOT NULL DEFAULT 'core'    -- 'core' | 'forge' | 'legacy'
);

CREATE TABLE IF NOT EXISTS plays (
  id          INTEGER PRIMARY KEY,
  device_id   INTEGER NOT NULL REFERENCES devices(id),
  game_id     TEXT    NOT NULL REFERENCES games(id),
  nonce_hash  BLOB    NOT NULL UNIQUE,
  started_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  spent_at    INTEGER
);

CREATE TABLE IF NOT EXISTS scores (              -- every accepted run (history, analytics)
  id           INTEGER PRIMARY KEY,
  play_id      INTEGER UNIQUE REFERENCES plays(id),
  device_id    INTEGER NOT NULL REFERENCES devices(id),
  game_id      TEXT    NOT NULL REFERENCES games(id),
  week_no      INTEGER NOT NULL,
  score        REAL    NOT NULL,
  rank_value   REAL    NOT NULL,                  -- score or −score, computed server-side
  rank_tb      REAL,                              -- normalized tiebreak
  metrics      TEXT,
  duration_ms  INTEGER NOT NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);

-- One row per device per game per scope. scope = week_no for weekly, 0 for all-time.
-- Upserted on each accepted score, so leaderboards read ≤ 10 rows instead of scanning history.
CREATE TABLE IF NOT EXISTS bests (
  game_id     TEXT    NOT NULL,
  scope       INTEGER NOT NULL,                   -- 0 = all-time, N = week N
  device_id   INTEGER NOT NULL,
  score_id    INTEGER NOT NULL REFERENCES scores(id),
  rank_value  REAL    NOT NULL,
  rank_tb     REAL,
  week_no     INTEGER NOT NULL,                   -- week the best was set (all-time rows)
  PRIMARY KEY (game_id, scope, device_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_bests_board
  ON bests(game_id, scope, rank_value DESC, rank_tb DESC);

CREATE TABLE IF NOT EXISTS weekly_champions (
  week_no INTEGER NOT NULL, game_id TEXT NOT NULL, place INTEGER NOT NULL,
  device_id INTEGER NOT NULL, score REAL NOT NULL,
  PRIMARY KEY (week_no, game_id, place)
) WITHOUT ROWID;

-- 0003_focus.sql
CREATE TABLE IF NOT EXISTS focus_sessions (
  id           INTEGER PRIMARY KEY,
  device_id    INTEGER NOT NULL REFERENCES devices(id),
  client_id    TEXT    NOT NULL,                  -- uuid made offline; makes sync idempotent
  kind         TEXT    NOT NULL,                  -- 'focus' | 'short' | 'long'
  planned_s    INTEGER NOT NULL,
  actual_s     INTEGER NOT NULL,
  started_at   INTEGER NOT NULL,
  ended_at     INTEGER NOT NULL,
  note         TEXT    NOT NULL DEFAULT '',
  updated_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (device_id, client_id)
);
CREATE INDEX IF NOT EXISTS idx_focus_feed ON focus_sessions(device_id, started_at DESC, id DESC);

-- 0004_forge.sql
CREATE TABLE IF NOT EXISTS forge_games (
  id          INTEGER PRIMARY KEY,
  public_id   TEXT    NOT NULL UNIQUE,            -- 10-char random, used in URLs
  device_id   INTEGER NOT NULL REFERENCES devices(id),
  prompt      TEXT    NOT NULL,
  spec        TEXT    NOT NULL,                   -- JSON: title, verb, ending, scoring
  code        TEXT    NOT NULL,                   -- the generated module
  status      TEXT    NOT NULL,                   -- 'ready' | 'failed' | 'hidden' | 'promoted'
  model       TEXT, tokens_in INTEGER, tokens_out INTEGER, cost_usd REAL,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_forge_recent ON forge_games(status, created_at DESC);

-- 0005_golf.sql  (optional: only if you want saved rounds; scans themselves are not stored)
CREATE TABLE IF NOT EXISTS golf_rounds (
  id INTEGER PRIMARY KEY, device_id INTEGER NOT NULL REFERENCES devices(id),
  round_json TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
```

### Leaderboard queries

```sql
-- Weekly (current week) or All-time (scope 0): same query, top 10
SELECT d.moniker, d.visit_count, b.week_no, s.score
FROM bests b
JOIN devices d ON d.id = b.device_id
JOIN scores  s ON s.id = b.score_id
WHERE b.game_id = :game AND b.scope = :scope
ORDER BY b.rank_value DESC, b.rank_tb DESC, s.created_at ASC
LIMIT 10;
```

Each board row shows **Week · Moniker · visits · Score**, exactly the columns you asked for.
One row per device (its best), so a single enthusiastic player can't fill the board with ten
of their own runs. The covering index means the query reads about ten rows, which matters
because Turso bills rows read.

---

## 7. Integer vs. string ids

**Use `INTEGER PRIMARY KEY` internally, and never use it as the thing that proves who you are.**

| Question | Answer |
| --- | --- |
| integer or bigint? | Same thing in SQLite: `INTEGER` is a signed 64-bit value. Max 9.2 × 10^18. |
| Will JSON / JavaScript choke? | JS numbers are exact to 2^53 (9 × 10^15). You'll never get near it. |
| Realistic scale | Hundreds to low tens of thousands of devices; maybe a few million score rows over years. Trivial for either type. |
| Why integer, then? | `INTEGER PRIMARY KEY` *is* the SQLite rowid: no separate index, 1–8 bytes per key vs. 36 for a UUID string, and every foreign key and index on `scores`, `bests`, `visits` shrinks with it. Smaller indexes = fewer pages read = lower Turso bill. |
| The real risk with integers | They're guessable and leak counts ("I'm device 412"). So the **credential is the random token**, stored hashed, and URLs that strangers see use a random `public_id` (forge games). The integer only ever appears server-side or as a harmless display. |
| When would strings win? | IDs minted offline on many clients that must merge without a server. That's exactly the Pomodoro log, so it carries a client-generated `client_id` UUID *in addition to* its integer key. |

`world-circuit` used TEXT UUIDs everywhere; the new schema changes that for the reasons
above. Game ids stay as human-readable slugs because they're permanent names, not counters.

---

## 8. Arcade

- **Port:** copy `src/games/**`, `src/feed/**`, `src/components/score/**` into
  `src/apps/arcade/`. Registry, contract, constitution tests unchanged.
- **Score flow, now actually server-side:**
  1. When a game becomes visible and the first input arrives: `POST /api/arcade/plays` → server
     stores `plays` row with `started_at` and a hashed nonce, returns `{ playId, nonce }`.
  2. On `onGameOver(result)`: `POST /api/arcade/scores` with `{ playId, nonce, result }`. The
     server rejects if the nonce is spent/expired (15 min), if `now − started_at` is less than
     `min_duration_ms` or less than the claimed survival time, if the score is outside
     `[score_min, score_max]`, or if the device exceeds 30 submissions / 10 min. It computes
     `week_no` and `rank_value`, inserts into `scores`, upserts `bests` for scope `week_no`
     and scope `0` only when better, and returns both boards plus your ranks.
- **No more name typing.** The 1–6 char tag input goes away: your moniker *is* your name. The
  post-game overlay becomes "Mission 2 · 41.3s · #3 this week · #12 all-time" with the two
  boards in tabs. (Optionally keep a 6-char "initials" flair later; not needed for v1.)
- **Legacy scores:** export whatever is in the current Turso `scores` table, create one
  `legacy` device per distinct old tag (moniker `Legacy · VICTOR`), and import into all-time
  bests with `week_no = 0` (shown as "Pre-season"). They appear on All-time, never on Weekly.

---

## 9. Forge: prompt-to-game, on the fly

The existing `build-agent.md` designs a nightly job that opens PRs. That stays as the path for
promoting a game into the permanent arcade. The new requirement (type a prompt, play in under
a minute) needs **runtime-generated code**, which is untrusted by definition. The design below
makes that safe.

### Flow

```
ForgePanel  ──POST /api/forge {prompt}──▶  1. rate limit (3 per device per day, global $ cap)
                                           2. Haiku-class call: moderate + restate as a spec
                                              (title, one verb, ending, one number, asc/desc)
                                              → reject or ask one clarifying question
                                           3. Sonnet-class call: generate ONE self-contained
                                              JS module against the forge runtime contract
                                              (constitution + Dendrite Dodge as the example,
                                              both in a cached prompt prefix)
                                           4. static checks: size < 40 KB, deny-list tokens
                                              (fetch, XMLHttpRequest, WebSocket, import(,
                                              localStorage, document.cookie, eval, Function()
                                           5. store forge_games row, return public_id
   ◀── streamed status: "Reading prompt…", "Building…", "Testing…" ──
SandboxFrame loads /forge-runtime.html in an iframe and posts the code in
```

### The sandbox (the part that makes this safe)

- `<iframe sandbox="allow-scripts">` with **no `allow-same-origin`**. The game runs in an opaque
  origin: it cannot read the site's cookies, localStorage, or DOM, and cannot call `/api` with
  the visitor's identity.
- The runtime page is served with `Content-Security-Policy: default-src 'none';
  script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; connect-src 'none';
  img-src data:`. **`connect-src 'none'` blocks all network access** even if a deny-list check
  is evaded.
- The game gets a 600×600 canvas and a tiny API: `wc.ready()`, `wc.gameOver({ score })`,
  `wc.onPause(fn)`. Communication is `postMessage` only, and the parent validates every message
  shape.
- **Liveness check:** if `wc.ready()` doesn't arrive within 3s, or the frame stops painting, the
  parent shows "This one didn't boot, try rephrasing" and offers one automatic retry with the
  error text fed back to the model.

### Scores and visibility

- Forge games get their **own** per-game board, never mixed into the core weekly boards
  (the server can't validate bounds for a game it has never seen).
- A generated game is shareable via `/arcade/forge/:publicId`. A "Recent creations" strip shows
  the last few public ones; you can hide any with `status = 'hidden'`.
- **Promote** a great one: a script opens a PR that runs it through the existing constitution
  gates as a real registry game (`origin: 'agent'`, credited to the creator's moniker).

### Cost guardrails

Prompt caching on the ~20k-token constitution prefix, 3 generations per device per day, a hard
monthly spend cap enforced in `api/_lib/anthropic.ts` (sum of `forge_games.cost_usd` this month),
plus the spend limit on the API key itself. Model ids live in one constant
(today: `claude-haiku-5-5` for triage, `claude-sonnet-5-5` for the build).

---

## 10. Focus (Pomodoro)

- **Timer accuracy:** store `startedAt` and compute remaining time from `Date.now()` on every
  frame; never count down with `setInterval` (browsers throttle background tabs to once a
  minute). Survives tab switches and phone lock.
- **Completion:** chime (Web Audio, user-initiated first), optional Notification, and a new log
  entry. Screen Wake Lock while running, toggleable.
- **Local-first log:** each completed session is written to IndexedDB immediately with a
  `client_id`, then synced in the background to `/api/focus/sessions` (idempotent on
  `(device_id, client_id)`). Works offline at a café; survives a Safari storage purge because
  the server has a copy keyed to the device cookie.
- **Infinite scroll:** keyset pagination on `(started_at, id) < (cursor)`, 30 rows per page,
  grouped by day with a sticky date header and a daily total.
- **Notes:** each row has an inline textarea that autosaves (debounced 600ms, `PATCH` with
  `updated_at`; last write wins). Tiny "saved" tick, no save button.

## 11. Golf (Wolf · Skins · Snake · Flagstick)

### New round model

```ts
interface Round {
  players: { id: string; name: string }[];
  holes: { n: number; par: number }[];          // 9 or 18
  entries: Record<number /*hole*/, Record<string /*playerId*/, HoleEntry>>;
  settings: {
    unitPrice: number;
    games: { wolf: boolean; skins: boolean; snake: SnakeSettings; flagstick: FlagstickSettings };
  };
}
interface HoleEntry { strokes?: number; wolfPoints?: number; skin?: boolean; putts?: number }
interface SnakeSettings { enabled: boolean; penalty: number; ownerId: string | null; threePutts: number }
```

- **Engine** (`shared/golf/engine.ts`): the current wolf, skins, snake and settlement formulas,
  ported line for line and locked down with tests that reproduce today's outputs before any
  change. Each game is a module `{ id, isEnabled(round), net(round): Record<playerId, dollars> }`;
  totals are summed and fed to the existing settlement algorithm. Flagstick plugs in as one more
  module once its rules are pinned down.
- **Snake toggle:** a switch in the Games section. Off = section collapsed and the module
  returns zeros. On = penalty, 3-putt count (or auto-counted from `putts ≥ 3` when entered per
  hole) and an **owner dropdown populated from the current player names**.
- **Persistence:** the round autosaves to localStorage on every change, so a phone that locks
  on the 14th green doesn't lose the match. "New round" clears it with an undo toast.

### Scorecard scan

1. `<input type="file" accept="image/*" capture="environment">` opens the rear camera on phones
   (or the photo library); desktop gets a file picker / drag-drop.
2. The browser downsizes to ~1600px longest edge, JPEG q≈0.8 (≈300 KB), so uploads are fast
   on course cell signal and well under the function body limit.
3. `POST /api/golf/scan` sends the image plus the current player names to a vision-capable
   Claude model with a strict JSON schema: holes with par, each player's strokes per hole, any
   wolf/skins marks found, and a per-cell confidence.
4. **Review grid, never auto-commit.** Detected names are matched to existing players (fuzzy),
   low-confidence cells are outlined in amber, and nothing hits the payout until you tap
   "Apply". Handwriting OCR will be wrong sometimes; the review step is what makes it trustworthy.
5. If the card has strokes but no skins marks, skins are **computed** (lowest unique score on
   a hole wins it; carryovers as a setting). Wolf points are read if written; otherwise they're
   entered per hole (the wolf's partner choice isn't on a scorecard).
6. The photo is processed in memory and not stored.

## 12. Odds (betting calculator)

All conversions go through implied probability `p` (0–1) in `shared/odds.ts`:

| From | To American |
| --- | --- |
| `p ≥ 0.5` | `−100 × p / (1 − p)` (favorite) |
| `p < 0.5` | `+100 × (1 − p) / p` (underdog) |
| decimal `d` | `p = 1/d` |
| "$1 wins $X" (profit per $1, i.e. X-to-1) | `p = 1 / (X + 1)` |

Every field is live and linked: type in any one (implied %, American, decimal, "$1 wins", or
fractional) and the others update. Exactly 50% displays as **+100** ("even").

> **Check your example before we build it:** 33.3% is decimal 3.0 (a $1 bet returns $3 total,
> $2 profit), which is **+200**, not +300. **+300** is 25%, decimal 4.0, or "$1 wins $3"
> (3-to-1). The calculator will show all of these side by side so the "3x" ambiguity is
> visible. See open question 2 in `03-BUILD-PLAN.md`.

Nice-to-haves for later: a two-sided vig/no-vig calculator, and a parlay combiner.

## 13. Welcome and About

- **Welcome:** large "Week 7" with a countdown to Sunday 00:00 PT, a greeting chip
  ("Welcome back, Mission 2 · visit 14 · 3 this week"), six app cards, and a "This week in
  World Circuit" strip with the top score per game.
- **About:** short bio and a **Life Wisdom** section. Quotes live in
  `src/apps/about/content/quotes.ts` (`{ text, author, note? }`) so you edit content without
  touching layout. One quote is featured large and rotates daily (seeded by Pacific date).

---

## 14. Design system

One dark base so the arcade feels native, with a warm accent per app so each page has its own
identity inside the same frame.

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#0c0e13` | page |
| `--surface` / `--surface-2` | `#141720` / `#1b1f2b` | cards / inputs |
| `--line` | `#262b3a` | borders |
| `--text` / `--muted` | `#ecebe6` / `#8b90a0` | warm off-white body, muted labels |
| `--arcade` | `#4f8cff` | World Circuit (keeps the existing blue) |
| `--focus` | `#ff6b57` | Pomodoro (tomato) |
| `--golf` | `#3ccf7a` | Golf (fairway, from payout's green) |
| `--odds` | `#f5b83d` | Betting (gold) |
| `--about` | `#b79cff` | About |

- **Type:** Space Grotesk for display and headings, Inter for body, JetBrains Mono for every
  number (scores, timers, odds, money) so digits don't jitter as they change. Self-host the
  fonts (no third-party font CDN, no layout shift).
- **Shell:** desktop = 232px left sidebar with the six apps (each with its accent dot) and the
  identity chip pinned at the bottom. Mobile = 52px top bar (logo, Week chip, moniker chip) and
  a 5-tab bottom bar (Home, Arcade, Focus, Golf, Odds); About sits behind the moniker chip menu
  and the Welcome page.
- **Arcade height budget on mobile:** 52 top + 96 header + board + 56 actions + 32
  instructions + 56 tab bar. On a 390×844 phone the board is still `min(358, ~470) = 358px`,
  so the tab bar costs nothing there. On very short screens the tab bar hides during an
  active run.
- Light mode is optional later via the same tokens; the games' own canvases stay dark.

## 15. Security and privacy checklist

- All DB and AI credentials server-only. `envPrefix` stays `VITE_` only. A CI check fails the
  build if `dist/` contains `TURSO_` or `sk-ant`.
- No PII collected. IPs are only used as `sha256(ip + daily salt)` for rate limiting and are
  never stored raw.
- Device tokens hashed at rest; cookie `HttpOnly; Secure; SameSite=Lax`.
- Forge games in an opaque-origin sandbox with `connect-src 'none'`.
- Scorecard photos never persisted.
- Strict CSP on the main site; forge runtime has its own CSP on its own path.
