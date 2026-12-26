# Decisions

Format: number, date, decision, why, alternatives rejected (U6.3). Newer decisions override
older ones and override anything in `docs/`.

---

### DEC-001 · 2026-12-04 · One app, one Vercel project, Turso

Vite + React 19 + TS + Tailwind v4 + react-router SPA, Vercel Functions for `api/`, Turso for data.
**Why:** both source apps already use React + Vite on Vercel; world-circuit already moved to Turso.
**Rejected:** Next.js (no SSR need), Astro islands (too much shared client state), separate apps
behind subpaths (two design systems).

### DEC-002 · 2026-12-04 · Anonymous device identity

Server-issued 128-bit token, stored hashed, sent as an HttpOnly cookie with a localStorage mirror.
Each device gets a permanent Bay Area neighborhood moniker (least-used name, then "Mission 2").
A visit is a request after 30 minutes of inactivity.
**Why:** no logins; the cookie survives Safari's 7-day script-storage purge.
**Rejected:** localStorage only (Safari purge), fingerprinting (privacy).

### DEC-003 · 2026-12-04 · Integer ids internally

`INTEGER PRIMARY KEY` for internal ids; never used as a credential. Random token for identity,
random `public_id` for shareable Forge games, client UUID for offline Focus sync.
**Why:** compact indexes, fewer Turso rows read, no realistic overflow risk (64-bit).
**Rejected:** TEXT UUIDs everywhere (bigger indexes, no benefit at this scale).

### DEC-004 · 2026-12-22 · Week number is the week of the calendar year

Supersedes the "weeks since launch" design in `docs/02-ARCHITECTURE.md` §5.

- Weeks run **Sunday 00:00 to Saturday 23:59, America/Los_Angeles**.
- **Week 1 is the Sunday-to-Saturday week that contains January 1.** Weeks are never split, so a
  week that crosses New Year belongs to the new year.
- Stored as `week_key = week_year * 100 + week_no` (for example `202652`). Display "Week 52".
  All-time rows display "Week 52 · 2026".
- Computed on Pacific calendar dates (not milliseconds) so DST cannot misfile a row.

Test cases for `shared/week.ts` (checked):

| Pacific date | Day | week_key |
| --- | --- | --- |
| 2026-12-22 | Tue | 202652 |
| 2026-12-26 | Sat | 202652 |
| 2026-12-27 | Sun | 202701 |
| 2027-01-01 | Fri | 202701 |
| 2027-01-03 | Sun | 202702 |
| 2027-03-14 | Sun (DST starts) | 202712 |
| 2027-12-25 | Sat | 202752 |
| 2027-12-26 | Sun | 202801 |

**Why:** Victor's call; reads naturally ("Week 52") and still flips every Sunday.
**Rejected:** ISO 8601 weeks (start Monday), weeks since launch.

### DEC-005 · 2026-12-22 · No legacy scores

Scores from bttxenergy.com are **not** carried over. Leaderboards start empty. Drop the legacy
import step and the `legacy` origin from the plan. (Still rotate the old Turso token; see
`docs/01-AUDIT.md`.)

### DEC-006 · 2026-12-22 · Light by default, dark mode opt-in

White background is the default for everyone. A theme switch offers Light, Dark, and Match
system; the choice is remembered per device. Arcade game boards keep their own dark canvas in
both themes (they read as screens). Supersedes the dark palette in `docs/02-ARCHITECTURE.md` §14
and the look of `docs/mockups.html` (layouts there still apply).

### DEC-007 · 2026-12-22 · Odds are built around contract price

Primary input is **price per $1 contract** (cents), which equals implied probability. Example to
use as the first test: 20¢ (20%) → American **+400**, decimal **5.00**, fractional **4:1**; risk
$10.00 to win $40.00 profit, $50.00 total payout. Formulas: p ≥ 0.5 → −100·p/(1−p); p < 0.5 →
+100·(1−p)/p; decimal = 1/p; fractional = (1−p)/p reduced. All fields linked; a stake field
shows profit and total payout.

### DEC-008 · 2026-12-22 (revised) · Flagstick rules

Every time a player's ball lands **within one flagstick length of the hole on its first shot
onto the green**, one unit ($1 by default, editable) goes in the pot. The pot keeps growing all
round. **The last player to do it wins the whole pot.**

Funding is a **setting in the app**, chosen per round:
- **Split:** each unit is paid in equal shares by all players (winner's net = pot minus their own share).
- **Everyone pays:** each time someone qualifies, every player puts in one unit.

Payouts are exact to the cent, **not** rounded to whole dollars. Shares that do not divide evenly
are kept in integer cents with the leftover cents assigned deterministically (for example to the
players earliest in tee order) so the ledger always sums to exactly zero.

### DEC-009 · 2026-12-22 (revised) · Wolf is tracked hole by hole, points set in the app

The app records, for each hole: who is the wolf (rotating tee order, editable), the wolf's choice
(partner, lone wolf, or blind wolf), and who won the hole (from strokes, with manual override).
**Point values are editable in the app** (partner team win, opponents beat the team, lone wolf
win, lone wolf loss, blind wolf win, blind wolf loss, and ties), saved with the round and
remembered as the device's default for the next round. Ship sensible defaults and show them
plainly. Who is wolf on the last holes (keep rotating, or the player furthest behind) is also a
setting. Payout keeps the existing formula: points minus the group average, times unit price.

### DEC-010 · 2026-12-22 · Poker cash game payout

New app. Players buy in (with any number of rebuys), cash out a chip count at the end, at a set
chip-to-dollar rate. Net = cash-out value minus total buy-ins. If chips out do not equal chips
in, show the difference and make the host resolve it before settling. Settles through the same
`settle()` as golf.

### DEC-011 · 2026-12-04 · Ported code

Record each port here with source repo and commit:
- world-circuit @ `9363033` (games, registry, feed, constitution)
- payout @ `0515381` (wolf/skins/snake math, `calculateTransactions`)

### DEC-012 · 2026-12-22 · Build end to end in one run

Victor wants Claude Code to build the whole site end to end and show him the finished product.
For this build, the per-phase approval in U12.2 is waived: Claude Code writes its plan to
`docs/BUILD-LOG.md`, then proceeds through every phase without stopping for approval. It stops
only for (a) credentials or accounts it cannot create itself, asked for once, all together, at the
start; and (b) anything destructive or irreversible outside this folder (deploying to production,
changing DNS). Every other open choice is decided with good judgment and recorded here.
The finished product must run fully on Victor's machine without any cloud account: a local
libSQL file stands in for Turso, and Forge and scorecard scanning work when an Anthropic key is in
`.env.local` and explain themselves gracefully when it is not.

### DEC-013 · 2026-12-22 · Money is exact to the cent everywhere new

Poker and Flagstick settle to the cent. Snake keeps its current whole-dollar rule (it is ported
behavior covered by golden tests); a setting may offer cents for Snake too, defaulting to the old
behavior.

### DEC-014 · 2026-12-22 · One command runs everything

`npm run dev` runs the `api/` functions inside Vite (`scripts/local-server.ts`), so the site needs no
Vercel account to run. `npm run preview` serves the real build with the headers from `vercel.json`.
Server settings come only from `.env.local`. An Anthropic key in the shell is ignored on purpose, so
another tool's key is never spent by accident.

### DEC-015 · 2026-12-22 · Data model is smaller than docs/02

No `games`, `weekly_champions` or `golf_rounds` tables. Score rules live in `shared/arcade.ts`. Last
week's winners are a query. Golf rounds and poker games stay on the device. AI spending has its own
table, `ai_usage`, so failed calls count toward the cap.

### DEC-016 · 2026-12-22 · Claude is called with plain fetch

One thin wrapper, `api/_lib/claude.ts`, instead of the SDK, to keep the dependency list to the four in
CLAUDE.md. Haiku 5.5 plans a Forge game, Sonnet 5.6 writes it, Opus 5.6 reads scorecards. Spending
stops at $10 a month unless `AI_MONTHLY_CAP_USD` says otherwise. The money is reserved before the
call, so many requests at once cannot pass the cap.

### DEC-017 · 2026-12-22 · Sandbox layers for Forge

The wall is the sandboxed frame plus its own policy (no network, no storage, no parent). The main
page's `frame-src 'self'` stops a game from sending its own frame elsewhere. WebRTC is removed before
the game loads, because the policy does not cover it in every browser. The code check before saving
is only a second fence. `npm run showcase` attacks all of this on every run.

### DEC-018 · 2026-12-22 · Wolf defaults

Points for each player on the winning side: team win 2, others beat the team 3, lone win 4, others
beat a lone wolf 1, blind win 6, others beat a blind wolf 2, tie 0. All editable (DEC-009). These are
a common set, not Victor's house rules. Change `DEFAULT_WOLF_POINTS` if the group plays differently.

### DEC-019 · 2026-12-22 · Fewest payments

`settle()` keeps the old app's method and order, and also searches for groups that settle among
themselves (up to 14 players). It uses the search only when that takes fewer payments.

### DEC-020 · 2026-12-22 · Arcade limits

- An Ion Flow time under 1.0 second is not saved. A lucky one-tap board would hold the record forever.
- A Forge game is listed only after someone finishes it once, so broken ones stay out of sight.
- Three long dashes in the ported games' on-screen text were replaced (U13). Nothing else in
  `src/apps/arcade/games/` changed.

### DEC-021 · 2026-12-22 · Design choices

System fonts, so nothing loads. Phone tabs are Home, Arcade, Golf, Poker and Focus. Odds and About are
one tap from Home and from the neighborhood name, which also holds the theme switch. Poker chip value
is set as "every $X gets you Y chips". A 50% chance shows -100, from the DEC-007 formula, not the +100
in docs/02.

### DEC-022 · 2026-12-22 · Works offline after the first visit

A small service worker saves the page and the Golf, Poker, Focus and Odds code. It never saves `/api`
answers or the Forge sandbox page. The Focus log is written to the device first, then synced.

### DEC-023 · 2026-12-22 · Browser tests without a new dependency

`scripts/showcase.mjs` drives the installed Google Chrome over its debugging protocol. Playwright would
do more, but it needs a dependency approval and this covers the definition of done.

### DEC-024 · 2026-12-23 · Odds lead with US odds and chance

Victor thinks in US odds and percent, so those two boxes come first. The $1 contract price from DEC-007
moves to the second row. The math is unchanged. What is typed is kept on the device, and up to 50 bets
can be saved there.

### DEC-025 · 2026-12-23 · Shared bets live in the link

`/odds/bet/<odds as a fraction>/<cents>` holds the whole bet, so there is no table and nothing to clean
up. `api/odds/bet.ts` serves the normal page with that bet's preview tags, and `api/odds/picture.ts`
draws the picture. Links have no free text, so nobody can put their own words on this domain.
**Rejected:** `@vercel/og`, a new dependency for one simple picture. Letters come from Mukta Mahee
(SIL Open Font License), drawn once by `scripts/make-picture-font.mjs`.

### DEC-026 · 2026-12-23 · The YouTube video sits in its own page

`public/video.html` holds the video and is the only page allowed to load YouTube. The site's
`frame-src 'self'`, part of the Forge sandbox (DEC-017), stays as it was. It uses YouTube's
no-cookie address and loads only when someone scrolls near it.

### DEC-027 · 2026-12-23 · Heat Sink stays

Victor loves it. It is a hand-written Forge game in `api/_lib/forge-example.ts`, part of the code and not
a database row, so it is always listed. Do not remove it.

### DEC-028 · 2026-12-23 · A much longer neighborhood list

Victor's own list replaces the first 60 names. It lives in `shared/neighborhoods.ts`, by city. A name
shared by several cities is used once. A plain "Downtown" carries its city. Names too long for the top
bar of a 375px phone were shortened, and the browser check measures every name. Devices that already
have a name keep it (DEC-002).

### DEC-029 · 2026-12-24 · The site is Sweet Victoree

The name in the top bar, browser tab, home screen icon and link previews. The address will be
sweetvictoree.com. The About page still says Victor Ranu, because that is a person. No address is written
in the code. Phones show "Wk 52" so that every neighborhood name still fits.
**Note:** a device's name and scores belong to a cookie for one address. Moving from victoreehq.com to
sweetvictoree.com gives every device a new neighborhood, and old scores stay under the old names.

### DEC-030 · 2026-12-24 · Heat Sink is the fifth arcade game

It has its own folder in `src/apps/arcade/games/` and its own leaderboard. The Forge copy stays as the
example Claude learns from (DEC-027), and its old address sends people to the arcade. No migration was
needed: scores are stored by game name.

### DEC-031 · 2026-12-24 · Lithium Plating layout, and clearer results

The score and clock sit beside the board, not above it, so they cannot overlap and the board is bigger.
Swipes count anywhere on the game screen. This game no longer matches the world-circuit copy. A run that
does not beat your best now says which score still counts. Boards keep one row per device.

### DEC-032 · 2026-12-24 · Lemon Drop is the demo under "Make a game"

Heat Sink moved to the arcade (DEC-030), so "Make a game" lists a new hand-written game instead:
`api/_lib/forge-demo.ts`. It runs in the same sandbox as games Claude writes and is always last in the
list. Heat Sink stays the example Claude learns from.

### DEC-033 · 2026-12-24 · The name opens only you

Odds and About were listed under the neighborhood name on phones because the tab bar held five pages.
Odds is now the sixth tab. About stays one tap from Home. The name opens your visits and the theme
switch, nothing else. Replaces the tab part of DEC-021.

### DEC-034 · 2026-12-24 · Type what you want to win

"You win" is a box like "You risk". The one typed last stays put when the odds change and the other
follows. The stake is rounded to the nearest cent, so on long odds the win can differ from what was
typed; the page shows the real win and says so. Links and saved bets still hold odds and stake only.

### DEC-035 · 2026-12-24 · FORGE_MODEL picks the model that writes games

It accepts only Claude models with a price in `api/_lib/claude.ts`, because the monthly cap needs one.
An unknown name is logged and Sonnet is used. Planning stays on Haiku and card reading on Opus. Gemini is
not built in: it is a second provider, with its own key, request format, prices and approval.

### DEC-036 · 2026-12-24 · Gemini support alongside Claude in Forge

Extends DEC-035 so Forge can benchmark Gemini models (`gemini-helium`, `gemini-4-hydrogen`,
`gemini-4-neon`, `gemini-4-carbon`) directly via `FORGE_MODEL` using `GEMINI_API_KEY`. Model prices
and the shared monthly budget reservation moved to `api/_lib/ai-budget.ts`, and `api/_lib/gemini.ts`
speaks the Gemini streaming REST API (`streamGenerateContent?alt=sse`) with no new dependencies.
Planning stays on Haiku when `ANTHROPIC_API_KEY` is set (so Claude vs Gemini game builds share the
same spec planner) and falls back to `gemini-helium` when only `GEMINI_API_KEY` is set. Scorecard
scanning stays on Claude Opus.

### DEC-037 · 2026-12-24 · Scorecard scanning is removed

Nobody has asked for it, and it needed a Claude key of its own. The page, the function, the reader and
its tests are gone, and the site no longer asks for the camera. Scores are typed in. To bring it back,
start from commit a1e6208, the last one that has it.

`gemini-helium` writes the games. On 2026-12-24 all four Gemini models built one playable game each from
the same idea with a real key: helium 25s and $0.05, hydrogen 24s and $0.05, neon 45s and $0.10, carbon
49s and $0.11. Helium looked the most finished. One game each is a first look, not a benchmark.

### DEC-038 · 2026-12-24 · The root tsconfig has options for Vercel

Vercel type-checks `api/` with the nearest `tsconfig.json` and does not follow project references. Ours
held only references, so every deploy logged errors such as "Cannot find name 'process'". They never
stopped a deploy or changed the running code. The root file now names the Node types and ES2023.

### DEC-039 · 2026-12-25 · Hedging lives under the bet in Odds

Type the odds on the other side and see what you make either way. "Lock it in" is the stake that makes
the same whoever wins, which is also the most that can be guaranteed; a test tries every other stake.
"Cover my bet" is the smallest stake that wins the first one back. Any other amount can be typed. The
math is in `shared/odds.ts`, in whole cents. The page says that a tie or a different point spread breaks
it. A shared hedge holds both bets in its link, like a bet does (DEC-025).

### DEC-040 · 2026-12-25 · Every shared link has its own picture

- **Pages and games:** fixed pictures in `public/share`, designed in `scripts/share-art.mjs` and made by
  `node scripts/make-share-pictures.mjs`, which plays each game to photograph it. Titles and text are in
  `shared/previews.ts`. The build saves one copy of the page per address, so no function runs to open one.
- **Scores:** `/arcade/g/<game>/score/<play>`. The server draws the score it saved, never one from the
  link. A score that was not saved shares the plain game.
- **Made games:** a card with the name and maker. The server does not run made code (DEC-017). This is
  the only free text on a card; it is escaped in the tags, and letters it cannot draw are left out.
- **Golf and poker results:** drawn on the phone and sent as an image with the text. They hold people's
  names, so they are never uploaded or put in a link (CLAUDE.md rule 8). Computers still copy the text.
- Score wording is repeated in `shared/arcade.ts`, because the ported game files cannot be loaded by the
  server. A test keeps the two the same.

**Adding a game** now also needs a line in `shared/previews.ts`, in the `vercel.json` game list, in
`shared/arcade.ts` and in `make-share-pictures.mjs`. Tests fail until the first three match.

### DEC-041 · 2026-12-25 · World Circuit is gone, and Alameda Landing made the games

World Circuit was the old site's name. Visitors now see "Arcade" and "Sweet Victoree". The arcade games
and Lemon Drop are credited to Alameda Landing, Victor's own neighborhood, which is
`OWNER_NEIGHBORHOOD` in `shared/neighborhoods.ts` and is never given to a visitor. No device had it.
Games people make keep the name of the device that made them, as before.

### DEC-042 · 2026-12-26 · Names are held for a visit and kept once they are earned

Changes DEC-002, where every device kept its name forever. In two days 140 names were given and only 6 of
those browsers started a game.

- **Held:** a new visitor has a name right away, until 30 minutes after the last thing they did. Starting a
  game holds it until that run can no longer be scored. A running Focus timer holds it until it ends.
- **Theirs:** an accepted score, a finished Focus session (not a break), a made game or a comment keeps it
  for good. Coming back on another Pacific day keeps it until 90 days without a visit.
- **Freed:** the name goes to the next person who needs it. Its last person gets it back if it is still free.
  Scores, visits, likes and logs belong to the device row, not the name, so nothing carries over.
- **How:** the name stays in `devices.moniker`, which the database already keeps unique, so two people can
  never share one. A freed device holds `~<id>` there. Each change is one statement (`api/_lib/names.ts`).
  **Rejected:** a separate names table (two places to keep in step), rebuilding `devices` (risky, five tables
  point to it).
- Numbers are now the lowest one free, because a count is wrong once names can be freed.
- Names given before this counted as earned until 2026-12-26, when 150 of 156 were released.
- **Live data only by name:** `npm run dev`, `db:migrate`, `names:release` and `owner:link` use the practice
  database whatever `.env.local` says. Only commands ending in `:live` use the real one. A test checks this.

### DEC-043 · 2026-12-26 · Victor's browsers are linked to one profile, without a password

One `devices` row is Alameda Landing. A linked browser keeps its own row and private ID and points at it
with `linked_to`, so one can be unlinked alone. `npm run owner:link:live` prints a link that works once, for
10 minutes. Only a hash of its code is stored, and the code sits after `#`, which browsers never send, so it
is in no log. Only the button on the page uses it up, so a chat preview cannot. Linking moves the browser's
scores, sessions, made games, likes and comments, all or nothing. They stay when it is unlinked.
Every owner request goes through `requireOwner()` on the server.
**Rejected:** a password (one more secret to lose). **Open:** Proterra policy asks for Okta, see HANDOFF.md.

### DEC-044 · 2026-12-26 · Likes

One per person and game, by primary key. The page says what the heart should be instead of "flip it", so a
double tap or a retry is harmless. A like does not earn a name. Science moved to the line under the buttons
to make room.

### DEC-045 · 2026-12-26 · Comments show right away, and reports hide them

Up to 200 characters, drawn as plain text. Links, emails and phone numbers are refused by
`shared/comments.ts`, on the page and again on the server. Two different people's reports hide a comment
until Victor keeps or deletes it. A kept one is not hidden by later reports. Deleting erases the words.
Limits are in `api/_lib/config.ts`. **Known limit:** without sign-in, someone can clear their browser and
come back as a new person, so blocks and the two-person rule slow people down but cannot stop them all.

### DEC-046 · 2026-12-26 · At most 12 functions

The first deploy of DEC-042 to DEC-045 failed. `api/` had grown from 12 files to 19, and Vercel's free plan
allows 12 functions, one per file. Eight arcade addresses now share `api/arcade/[action].ts`, with the code in
`api/_lib/arcade/`. The addresses did not change. `tests/deploy-limits.test.ts` fails above 12.
We are at 12, so the next new address has to join a shared file. **Rejected:** paying for Pro.

### DEC-047 · 2026-12-26 · Makers can change their games

Before this, every prompt made a new game, so fixing the controls of one meant starting over.

- **Who:** the person who made it, checked on the server by `requireOwnGame()`. Linked browsers count as one
  person. Someone who clears their browser loses this, because there are no logins.
- **Drafts:** an AI change makes a private draft, one per game. More changes build on it. Everyone else plays
  the old version until the maker uses the draft. Publishing names the draft that was tried, so one made in
  another tab never goes out unseen.
- **Never locked.** Each version has its own leaderboard instead: `forge:<id>`, then `forge:<id>@2` and so on.
  A run counts for the version it was played on. Going back a version brings its scores back. The address,
  likes and comments belong to the game. **Rejected:** a time limit on edits (stops fixes, protects little),
  one leaderboard for all versions (swipe and tap scores are not comparable).
- **10 AI changes a day**, apart from the 3 new games. A real one cost 4 cents and took 15 seconds with
  `gemini-helium`. All of it counts toward the monthly cap.
- **Rename** is free, keeps the scores and goes through the comment rules, because the AI does not see it.
- **Delete** sets the status to `deleted`, which no button turns back. The rows stay in the database. A game
  Victor hid is out of its maker's reach.
- The planner now uses the controls people expect, such as swipes for Snake, and "swipe" is one of its verbs.
