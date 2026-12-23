# Build victorranu.com

You are building Victor's personal website in this folder (`victor-ranu`): one cohesive, beautifully
made web app that brings together the things he has built and several new ones. You have full
creative freedom. No rigid templates, no defensive boilerplate, no committee-designed compromises.
Design it with your best instincts, with a Steve Jobs caliber product and design sensibility, where
taste, restraint, and clarity govern every decision. Strip away visual clutter and engineering
jargon so every page feels effortless to pick up and is understood at first glance. Make it deeply
interactive without ever overwhelming anyone, and fluid from the first tap to the result.

Obsess over the human journey. Someone lands here from a link a friend sent. In seconds they know
what this place is, they have a name (a Bay Area neighborhood), and they are playing a game. A
golfer on the 18th green snaps a photo of the scorecard and, a few taps later, everyone knows who
pays whom. A poker host types in buy-ins and chip counts and gets the fewest possible payments. Every
interaction should feel inevitable, responsive, and quietly extraordinary. Nobody should hunt through
menus to find what matters, and every result should be easy to share.

Creative freedom applies to the product and the design. It does not apply to correctness, security,
or the house rules below.

---

## 1. Read first

1. `CLAUDE.md` (and the two principles files it imports). These are binding.
2. `DECISIONS.md`. Where it disagrees with anything in `docs/`, **DECISIONS.md wins.**
3. `HANDOFF.md` for open questions.
4. `docs/01-AUDIT.md`, `docs/02-ARCHITECTURE.md`, `docs/03-BUILD-PLAN.md`: the audit, architecture,
   data model, and phases. `docs/mockups.html` shows page layouts and journeys; its dark look is
   superseded by DEC-006 (light by default).
5. The source apps, read-only, in `/Users/vranu/Documents/Source/Personal/`:
   - `world-circuit`: the four battery games, the game registry and contract, the feed, the
     constitution (`docs/world-circuit-constitution.md`), and the score UI.
   - `payout`: the Wolf, Skins and Snake math and the settlement algorithm in `src/App.jsx`.

There are no existing Pomodoro, odds or poker apps. Those are new.

## 2. What the site contains

| Page | Path | One-line purpose |
| --- | --- | --- |
| Welcome | `/` | This week's number, your neighborhood and visit count, every app one tap away |
| World Circuit | `/arcade` | 60-second battery games with weekly and all-time leaderboards, plus Forge |
| Focus | `/focus` | A Pomodoro timer and an endless log of sessions, each with a note |
| Golf | `/golf` | Wolf, Skins, Snake and Flagstick payouts, with scorecard scanning |
| Poker | `/poker` | Cash game buy-ins and cash-outs, settled in the fewest payments |
| Odds | `/odds` | Contract price or probability to US, decimal and fractional odds |
| About | `/about` | A short bio and the Life Wisdom quotes that drive Victor |

You decide the navigation and information architecture. Constraint: a phone shows at most five
primary destinations at once, and nothing important is more than two taps from Welcome.

## 3. The experience, page by page

### Identity and the week (everywhere)

- No sign-up, ever. On first visit the device gets a permanent Bay Area neighborhood name
  (Irvington, Mission, Centerville, SoMa, Marina, Niles, Noe Valley, Dogpatch, Rockridge, Temescal,
  Fruitvale, Willow Glen, and so on), and a visit count that grows on each return. Implementation
  is in `docs/02-ARCHITECTURE.md` §4 and DEC-002.
- The **Week Number is the week of the calendar year**, Sunday to Saturday, Pacific time, with
  week 1 being the week that contains January 1 (DEC-004, with test dates). Weekly leaderboards and
  weekly visit counts reset at Sunday midnight Pacific by being stamped with `week_key`, never by
  deleting anything.
- A first-time visitor should understand their neighborhood name without reading a paragraph.

### Welcome

The week number is the hero. Greet the visitor by neighborhood with their visit count. Show a sense
of time (when this week's boards reset). Introduce every app so that each one invites a tap, and
make the cards alive with the visitor's own state where it exists (their best score this week, a
golf round in progress, today's focus time).

### World Circuit (arcade)

- Port Dendrite Dodge, Lithium Plating, Electrolyte Flow (shown as Ion Flow, slug stays
  `electrolyte-flow`) and The Fast Charger with their registry, contract and constitution tests.
  The games themselves should need no changes.
- Fix what the audit found: all database access and score validation move to `api/`. The Turso
  token must never be in client code (DEC-001, CLAUDE.md hard rule 1).
- Players no longer type a tag. Their neighborhood is their name.
- **Weekly Leaderboard and All-Time Ranking**, one row per device (its best), showing Week,
  neighborhood, visit count, and score. All-time rows show the week and year the record was set.
- Old bttxenergy.com scores are **not** carried over (DEC-005).

**Forge (prompt-to-game).** A visitor types one sentence and gets a playable mini-game in under a
minute. Design in `docs/02-ARCHITECTURE.md` §9: moderate and restate the idea as a spec, generate
one self-contained game against the World Circuit rules, static checks, then run it **only** inside
the sandboxed iframe with no network access. Forge games get their own leaderboards. Rate limit per
device and a hard monthly spend cap. Make the wait feel alive with honest progress, never a spinner
alone. Check current Claude model ids in the docs before wiring them; keep them in one constant.

### Focus (Pomodoro)

Minimalist: only the timer and the log. The timer is driven by timestamps so it stays right when
the phone sleeps or the tab is in the background. Completed sessions land in an infinite,
scrollable log grouped by day, and every entry has a note that can be edited in place and saves
itself. Works offline; syncs when back online (`docs/02-ARCHITECTURE.md` §10).

### Golf payout

Build on the `payout` repo's logic. Port `calculateTransactions` and the Wolf, Skins and Snake
formulas into `shared/` and prove the port with golden tests that reproduce the old app's outputs
**before** changing anything (R9).

- **Hole by hole.** The round is a grid of holes (number, par) by players. Totals are derived.
- **Wolf is tracked hole by hole** (DEC-009): who is wolf, partner or lone or blind wolf, who won
  the hole. **Every point value is editable in the app**, saved with the round and remembered as
  this device's default. Ship sensible defaults and show them plainly, so changing one is obvious
  and never required.
- **Skins:** computed from strokes (lowest unique score wins the hole), with an option to enter
  them by hand.
- **Snake:** an on/off toggle. When on, a dropdown of the current player names assigns who holds
  the snake, and 3-putts grow the pot (auto-counted when putts are entered).
- **Flagstick** (DEC-008): every time a ball lands within one flagstick length of the hole on its
  first shot onto the green, one unit ($1 default, editable) goes in the pot. The pot keeps
  growing. The last player to do it wins the whole pot. Like Snake: a toggle, and the current
  holder updates as flagsticks are logged. **Funding is a choice in the app:** "Split" (each unit
  shared equally by all players) or "Everyone pays" (every player puts in a unit each time).
  Payouts are exact to the cent, never rounded to whole dollars, and always sum to zero.
- **Scan a scorecard.** Camera or photo upload. A vision model reads hole numbers, par, strokes,
  and any Wolf and Skins marks into structured JSON with per-cell confidence. Always end in a
  review grid where uncertain cells are visibly marked and nothing affects money until the user
  confirms. Photos are never stored.
- The round saves itself on the device so a locked phone on the course loses nothing.
- Results: net per player, a per-game breakdown, and the fewest payments to settle up, easy to share.

### Poker payout (new)

A cash game ledger (DEC-010). Add players, record each buy-in and rebuy, set the chip-to-dollar
rate, enter each player's chips at cash-out. Net = cash-out value minus buy-ins. If chips out do not
match chips in, say so plainly and help the host fix it before settling. Settle through the same
`settle()` function as golf. Saves itself during the game.

### Odds

Built around contract price (DEC-007). Typing a price per $1 contract or a probability updates US,
decimal and fractional odds instantly, and any of those can be typed too. A stake field shows
profit and total payout. Use this as the first test and as the example a newcomer sees:

> 20% (20¢ per contract) → American **+400**, decimal **5.00**, fractional **4:1**.
> Risk $10.00 to win $40.00 profit, for a $50.00 total payout.

### About

A short bio and a **Life Wisdom** section with Victor's favorite quotes, kept in one content file
so he can edit them without touching layout. Use clearly marked placeholders until he supplies the
text (HANDOFF.md).

## 4. Look and feel

- **White background by default.** Dark mode is an opt-in switch (Light, Dark, Match system),
  remembered per device (DEC-006). Both themes must feel designed, not inverted.
- Each app may carry its own accent color inside one shared system. Restraint first: generous
  space, few type sizes, one strong focal point per screen.
- Numbers that change (scores, timers, money, odds) use tabular figures so they never jitter.
- Motion is purposeful and quick, and respects reduced-motion settings.
- Phones first. Most visits and every golf round happen on a phone. Check every screen at 390px
  wide and on desktop, in both themes.
- Accessible by default: real buttons, visible focus, sufficient contrast in both themes.
- UI copy is plain and warm. No jargon, no em dashes, American English.

## 5. How to work: build it end to end, in one run

Victor wants to see the finished product, not a plan (DEC-012). Work autonomously from the first
commit to a finished, running site.

1. **Ask once, at the very start, then never again.** Before writing code, check what you need
   from Victor that you cannot do yourself (for example an Anthropic API key in `.env.local` for
   Forge and scorecard scanning). Ask for all of it in one short message. If he does not answer,
   keep building: everything must still work locally, and features that need a key explain
   themselves gracefully until one is added.
2. **Write your plan to `docs/BUILD-LOG.md` and keep going.** Do not wait for approval. Phases,
   folder layout, data model changes for DEC-004 to DEC-013, design direction in a few sentences,
   test plan. Append a short entry to the log as each phase finishes.
3. **Build every phase** of `docs/03-BUILD-PLAN.md`, updated for the new decisions: Poker
   belongs with Golf, the legacy score import is removed, and deployment steps that need Victor's
   accounts become a checklist instead of a blocker.
4. **Run fully local.** Use a local libSQL file (`file:.data/local.db`) in place of Turso, applied
   through the same migrations and the same `api/` code via `vercel dev` or an equivalent local
   server, so switching to Turso later is only environment variables.
5. Logic first, in `shared/`, with tests. Then the API. Then the interface. Commit after each
   working step with clear messages (U9.1).
6. **Verify like a skeptic, every phase.** Run build, lint and the full test suite. Open the app
   in the browser preview, use each feature end to end, and look at screenshots in light and dark,
   at 390px and desktop. Fix what you find before moving on. Never weaken a test to pass it.
7. **Decide, do not stall.** Any open choice not settled by `DECISIONS.md` or this prompt: pick the
   option that best serves the person using the site, record it as a new decision, and continue.
   Only stop for something destructive or irreversible outside this folder, such as deploying to
   production or changing DNS.
8. **Finish with a showcase.** When everything is done:
   - leave the app running locally and give Victor the URL,
   - write `docs/SHOWCASE.md` with screenshots of every page (light and dark, phone and desktop)
     saved in `docs/screenshots/`, and a two-minute tour of what to try,
   - report the test results as they are, anything not finished and why, and the deployment
     checklist (Vercel project, Turso database, env vars, domain) that needs his accounts,
   - update `README.md`, `DECISIONS.md` and `HANDOFF.md`.

## 6. Definition of done for the whole site

- The site runs locally from one documented command and serves all seven pages, light by
  default, with a working dark mode. A deployment checklist is ready for victorranu.com.
- A new device gets a neighborhood name and visit count; the week number matches DEC-004.
- All four games play; weekly and all-time boards work; a forged score sent straight to the API is
  rejected.
- Forge turns a sentence into a playable sandboxed game, and a hostile test game cannot reach the
  network, storage, cookies, or the parent page.
- Golf: a full 18-hole round with Wolf (custom point values), Skins, Snake and Flagstick (both
  funding options) settles correctly to the cent, golden tests match the old app, and a scanned
  card goes through review into payouts.
- Poker: a game with rebuys settles in the fewest payments and flags a chip mismatch.
- Odds: the 20¢ example above is exact.
- Focus: a session completed offline appears in the log with its note after syncing.
- No credentials in `dist/`, CI green, README, DECISIONS and HANDOFF current.
- `docs/SHOWCASE.md` shows every page and Victor has a running local URL.
