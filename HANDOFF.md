# Handoff

## Current state (2026-12-23)

- The whole site is built and runs locally: `npm install`, `npm run dev`, <http://localhost:5173>.
- Tour, test results and deployment checklist: `docs/SHOWCASE.md`.
- Decisions made during the build: `DECISIONS.md` DEC-014 to DEC-027.
- Added 2026-12-23: saved and shared bets with preview pictures, About page words and video.
- Everything is committed on `main` in a new local git repository. Nothing has been pushed or deployed.

## Not proven yet

- **Real Claude calls.** No API key was available. Forge and scanning were tested against a scripted
  stand-in that speaks the same format. Try three Forge ideas and one real scorecard photo first.
- **Real phones.** Checked in Chrome at phone size, not on an iPhone or in Safari.
- **Turso and Vercel.** Only the local database file and local server have been used.
- **Previews in WhatsApp and iMessage.** The tags and picture are tested, but those apps can only read a
  public address. Send yourself a bet link once the site is online.

## Needs Victor

1. **Hosting approval, before anything goes online.** First step in the checklist.
2. **Wolf points:** the defaults are a common set (DEC-018). Confirm they match the group's rules.
3. **Git email:** the new repository uses the name and email from the `payout` repository.

## Not built

Automatic retry when a finished Forge game fails to start, share pictures for each game, and a script
to promote a Forge game to the main arcade.

## Next step

Add an API key to `.env.local`, then try Forge and a scorecard scan with real answers.
