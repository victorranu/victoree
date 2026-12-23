# Handoff

## Current state (2026-12-22)

- Planning only. No application code yet.
- Plan: `docs/01-AUDIT.md`, `docs/02-ARCHITECTURE.md`, `docs/03-BUILD-PLAN.md`, `docs/mockups.html`.
- Decisions made since the plan (week of year, light theme, no legacy scores, odds, Flagstick,
  hole-by-hole Wolf, Poker) are in `DECISIONS.md` DEC-004 to DEC-010 and override `docs/`.
- Kickoff prompt for the build: `docs/KICKOFF-PROMPT.md`.

## Open items (do not block the build)

1. **About page content:** bio text and the Life Wisdom quotes. Build with clearly marked
   placeholders in one content file.
2. **Deployment:** victorranu.com DNS, Vercel project, Turso database, and rotating the old
   world-circuit Turso token. The build runs fully locally first (DEC-012); deploying needs Victor.

Resolved 2026-12-22: Flagstick funding is a per-round setting, payouts to the cent (DEC-008);
Wolf points are editable in the app (DEC-009); weeks never split across New Year (DEC-004).

## Next step

Run `docs/KICKOFF-PROMPT.md` in Claude Code. It builds every phase end to end (DEC-012).
