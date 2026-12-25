# Handoff

## Current state (2026-12-24)

- Sweet Victoree is live at <https://www.sweetvictoree.com>, on Vercel with a Turso database. Code is at
  `victorranu/victoree` on GitHub. www.victoreehq.com still serves the site too and should redirect.
- Tour, test results and deployment checklist: `docs/SHOWCASE.md`. Decisions: `DECISIONS.md` to DEC-035.
- Added 2026-12-24: Odds as a phone tab, week dates on Home, a "You win" box that sets the stake, `FORGE_MODEL`, Gemini support in Forge (`GEMINI_API_KEY`, `gemini-helium`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`), Lemon Drop as the "Make a game" demo, new name, Heat Sink in the arcade, Lithium Plating layout, clearer result message.
- `.env.local` points at the cloud database, so `npm run dev` writes to the live leaderboards. Clear
  `TURSO_DATABASE_URL` there to use a local file. `npm run showcase` always uses its own database.

## Not proven yet

- **Real AI calls.** No API keys were available. Forge (Claude and Gemini) and scanning were tested
  against scripted stand-ins that speak the same streaming formats. Try three Forge ideas and one real
  scorecard photo first.
- **Real phones.** Checked in Chrome at phone size, not on an iPhone or in Safari.
- **Previews in WhatsApp and iMessage.** The tags and picture are tested, but those apps can only read a
  public address. Send yourself a bet link once the site is online.

## Not built

Automatic retry when a finished Forge game fails to start, share pictures for each game, and a script
to promote a Forge game to the main arcade.

## Next step

Add `ANTHROPIC_API_KEY` and/or `GEMINI_API_KEY` in Vercel (or `.env.local`), then set `FORGE_MODEL` to
`gemini-helium` or `gemini-4-carbon` to benchmark Forge builds with real answers.
