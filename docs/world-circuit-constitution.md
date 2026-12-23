# The World Circuit Constitution

*The laws of the Circuit. Every game — hand-built or agent-built — obeys them.*

---

## Preamble

World Circuit is a vertical feed of complete games. A player scrolls, understands a game in
three lines, plays it in under two minutes, gets one number, sees where that number ranks in
the world, and scrolls on.

Everything below exists to protect that sentence.

A World Circuit game is not a small version of a big game. It is a **complete** experience
that happens to be short — the way a Flappy Bird run is complete. The player should finish a
run and feel one of two things: *"again"* or *"next."* Both are wins. Confusion is the only
loss.

Anyone may propose a game. Any theme is welcome — battery science was the beginning, not the
boundary. But every game earns its place in the feed by obeying these laws.

---

## Part I — The Ten Laws

These are hard requirements. A game that violates any one of them is not published, no matter
how good it is.

### Law 1 — One Screen

The game fits in one viewport with no scrolling, no panning, and no camera. The entire play
area is visible at all times. The board renders into a fixed **600 × 600 logical space** and
is scaled down to fit; it is never scaled up.

*Why:* the feed is the interface. A game that needs more room breaks the scroll.

### Law 2 — One Verb

A game has exactly one input mechanic. Hold. Tap. Rotate. Drop. Aim. Not hold *and* rotate
*and* a special button.

The four founding games each pass: Dendrite Dodge is *hold*. Fast Charger is *tap*. Ion Flow
is *rotate*. Lithium Plating is *place* (its four keys are all one verb, expressed with a
d-pad).

*Why:* one verb is learnable in the two seconds between scroll and play.

### Law 3 — Three Lines

The description is at most three lines and 240 characters. The instructions are **one line**.
If the game cannot be explained in three lines, it is too complicated for the Circuit.

No tutorial. No first-time walkthrough. No modal explaining the controls.

### Law 4 — Ten Seconds to Comprehension

A player who has never seen the game must understand the goal within ten seconds of the board
appearing. The idle state must communicate the game: show the player piece, show the hazard,
show the target. A blank board with a "Start" button teaches nothing.

### Law 5 — Two Minutes, and It Must End

**Every game terminates.** Skill may extend a run, but nothing runs forever.

Three legal endings:

| Ending | Example | Shape |
| --- | --- | --- |
| **Failure** | Dendrite Dodge, Fast Charger | Run ends on a mistake; skill extends it |
| **Timer** | Lithium Plating | Fixed window, score accumulates inside it |
| **Completion** | Ion Flow | Objective achieved; the clock is the score |

Median run: **20–60 seconds.** If your design has no natural cap, add escalating difficulty
until it does.

A game does **not** need a hard time limit. Dendrite Dodge and Fast Charger have no ceiling —
an exceptional player could in principle go for a very long time — and that is exactly right.
Escalating difficulty makes long runs progressively harder to sustain, so the run ends because
the player was finally beaten, not because a clock cut them off. That is the Flappy Bird
shape, and it is the shape we want.

What is rejected is a game where a competent player **cannot lose** — no failure state, no
timer, no completion condition, or difficulty that stops escalating so a run plateaus into
something safe and endless. If pressure never rises, the game does not end; it just gets
boring, and boring is the only failure mode the Circuit cannot survive.

Test for it this way: as time goes on, does the chance of surviving the next ten seconds keep
falling? If yes, the game ends on its own. If it flattens out, add escalation.

### Law 6 — One Number

A game produces exactly one canonical score and one sort direction, declared up front. A
tiebreaker is allowed. Two scoreboards is two games.

"You survived 41.3 seconds" is a score. "You earned a B+ across four categories" is not.

### Law 7 — No Memory

Every run starts identical. No saves, no levels, no unlocks, no currency, no difficulty
select, no progression that carries between runs. The 500th run and the 1st run begin from
the same state.

The only thing that persists is the leaderboard.

*Why:* the feed is anonymous-first. A stranger who scrolls in must face exactly the same game
as the world record holder.

### Law 8 — Instant Restart

Play Again returns to a fresh, playable state in under 100 ms, in one tap. No loading, no
countdown longer than the animation already on screen, no confirmation.

### Law 9 — Fair Randomness

Randomness may vary a run. It may never decide it. No unavoidable deaths, no unsolvable
boards, no spawn that kills the player before they can react. Every generated state must be
survivable by a perfect player, and the game must verify this at generation time when it
generates layouts.

Difficulty ramps with time or score, never with a random roll.

### Law 10 — Self-Contained

- No network calls from inside a game. Ever.
- No `localStorage`, `sessionStorage`, cookies, or any persistence.
- No imports beyond `react` and the shared `src/games/_shared/` helpers.
- No external assets, fonts, or CDNs. Draw it with canvas or DOM.
- Total added bundle weight under **40 KB** gzipped.
- No audio unless muted by default and toggled by an explicit tap.

*Why:* games are untrusted code in a shared feed. Self-containment is what makes it safe to
let the world contribute.

---

## Part II — Principles

Guidance, not gates. A game can ship while imperfect here, but reviewers will push back.

**P1 — Death is fast, restart is faster.** The gap between failing and playing again is where
retention lives. Keep it under two seconds of ceremony.

**P2 — The score should be *almost* better.** Great micro-games end with the player believing
one more run gets them a higher number. Design the failure so the mistake is legible and feels
like theirs.

**P3 — Difficulty ramps, it does not step.** Continuous escalation beats discrete levels.

**P4 — Skill floor at zero, skill ceiling high.** A first-timer scores something. An expert
scores ten times that. Both had fun.

**P5 — Legible in one glance.** High contrast, one accent color, no more than four visual
elements. The player must never wonder which thing is them.

**P6 — Both hands optional.** Playable one-thumb on a phone and with mouse or keys on desktop.
Same game, both places. Keyboard-only games are rejected; keyboard *as an alternative* is
encouraged.

**P7 — Respect the thumb zone.** On mobile, interactive elements sit in the lower two-thirds
of the board. Nothing critical hides behind the action bar.

**P8 — Theme is free, taste is not.** Any subject — physics, cooking, traffic, typing,
astronomy. But the theme should explain the mechanic, not decorate it. The best World Circuit
games are a real idea you can feel: dendrites *are* the obstacles.

**P9 — 60 fps or don't ship it.** A dropped frame in a reflex game is a stolen score.

**P10 — Quiet chrome.** The game is the content. No badges, streaks, confetti storms, or
popups competing with the board.

---

## Part III — Prohibited

Automatic rejection, no appeal:

- Hate, harassment, or targeting of real people or groups
- Flashing above 3 Hz, or rapid full-screen strobing (photosensitivity)
- Deceptive scoring, fake leaderboards, fake opponents, or manufactured urgency
- Anything that collects data about the player

This document governs **game design**, not content taste. Themes are wide open. Anything that
belongs in a content policy — what is acceptable subject matter, what infringes someone's
intellectual property — lives in a separate `TERMS.md` and is enforced by the moderation
layer, not by the game constitution.

---

## Part IV — Accessibility Floor

- Never encode critical information in **color alone** — shape, position, or label too.
- Contrast ratio 4.5:1 minimum for anything the player must read.
- Every game exposes a text `aria-label` describing its state to screen readers.
- No reaction window shorter than **250 ms**.
- Respect `prefers-reduced-motion`: suppress decorative motion, keep gameplay motion.

---

## Part V — The Technical Contract

A game is a folder containing a definition and a component.

```ts
// src/games/<slug>/definition.ts
export const definition: GameDefinition = {
  id: "dendrite-dodge",          // permanent slug, never changes
  title: "Dendrite Dodge",
  tagline: "…max 3 lines, 240 chars…",
  instructions: "…one line…",
  accentColor: "#e74c3c",
  verb: "hold",
  ending: "failure",             // failure | timer | completion
  expectedRunSeconds: [10, 90],
  scoring: {
    key: "score",
    label: "Survival",
    direction: "desc",           // higher is better
    format: (n) => `${n.toFixed(1)}s`,
    tiebreak: null,
  },
};
```

```ts
// the component contract
interface GameProps {
  onGameOver: (result: {
    score: number;               // the one number
    tiebreak?: number;
    metrics?: Record<string, number>;  // anything for Diagnostics
    clicks: number;
    durationMs: number;
  }) => void;
  paused: boolean;               // true ONLY when the card is off-screen
}
interface GameHandle { reset(): void; }
```

Rules of the contract:

- `onGameOver` fires **exactly once** per run.
- `reset()` returns to the idle state synchronously.
- The component cleans up every timer, listener, and `requestAnimationFrame` on unmount.
- When `paused` is true, the loop suspends and the clock stops. It does not end the run.
  `paused` is set **only** when the card scrolls off-screen. Overlays — comments, share,
  profile — never pause a live run. A player who opens comments mid-run will probably die,
  and that is fine; Play Again is one tap.
- The component never reads the viewport, the URL, or global state.

---

## Part VI — How the Agent Judges a Proposal

The World Circuit Agent reads a player's game description and answers three questions before
writing a line of code.

**1. Is there one verb and one number?**
If the description implies multiple mechanics or multiple scores, ask the player to pick one.
Suggest the sharpest one rather than asking an open question.

**2. How does it end?**
If the description does not imply an ending, propose one of the three legal shapes and ask
for confirmation. Never invent an endless game.

**3. Is it legible in three lines?**
Attempt to write the tagline. If it cannot be written in three lines, the concept is too big —
propose the smaller game hiding inside it.

### Feedback style

When requesting changes, the agent returns **at most three specific asks**, each citing the
law, each with a concrete suggestion:

> **Law 5 — It must end.** Your snake grows forever with no cap, so a strong player never
> stops. Suggestion: the arena shrinks by one tile every 10 seconds, which forces an ending
> around 90 seconds. Want that, or a fixed 60-second timer instead?

Never reject with a bare "does not comply." Never ask more than three questions at once.
Always offer a version that *would* pass.

### Automated gates before publish

Machine-checked, no human in the loop:

| Gate | Check |
| --- | --- |
| Types | `tsc --noEmit` clean |
| Lint | eslint clean, no `any` |
| Imports | allowlist only; no network, storage, or DOM-global access |
| Size | added gzip weight < 40 KB |
| Termination | fuzz harness drives random input for up to 180 s — `onGameOver` **must** fire. The fuzzer plays badly on purpose: it stands in for an average player, and an average player's run has to end. |
| Escalation | run the fuzzer at three skill levels; median run length must not flatten as skill rises without difficulty rising too |
| Single fire | `onGameOver` called exactly once |
| Cleanup | no `rAF` or listeners survive unmount |
| Reset | `reset()` restores the initial snapshot |
| Frame budget | median frame < 16 ms over a 30 s fuzz run |
| Fit | renders correctly at 600×600 and at 320×320 |
| Determinism | seeded run replays to the same score |

A game that passes all gates and all ten laws is published. A game that fails any gate goes
back to the author with the failing gate quoted.

---

## Part VII — Amendment

This constitution is versioned with the repo. Laws change by pull request with a written
rationale. Existing games are grandfathered for one release cycle, then must comply or be
retired from the feed.

**Version 1.0 — the four founding games are the reference implementation. When in doubt, ask
whether Dendrite Dodge would pass. If your game is farther from the spirit than that one, it
does not ship.**

*Play more.*
