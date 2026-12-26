# Handoff

## Current state (2026-12-26)

- Sweet Victoree is live at <https://www.sweetvictoree.com>, on Vercel with a Turso database. Code is at
  `victorranu/victoree` on GitHub. www.victoreehq.com still serves the site too and should redirect.
- Tour, test results and deployment checklist: `docs/SHOWCASE.md`. Decisions: `DECISIONS.md` to DEC-047.
- Added 2026-12-25: hedging in Odds, and a share picture for every page, game, score and made game. Golf and
  poker results share as an image.
- Removed 2026-12-24: scorecard scanning (DEC-037).
- Added 2026-12-24: Odds as a phone tab, week dates on Home, a "You win" box that sets the stake, `FORGE_MODEL`, Gemini support in Forge (`GEMINI_API_KEY`, `gemini-helium`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`), Lemon Drop as the "Make a game" demo, new name, Heat Sink in the arcade, Lithium Plating layout, clearer result message.
- `npm run dev` now uses the practice database in `.data/`, even though `.env.local` holds the live one.
  Only commands ending in `:live` use the real database (DEC-042).

## Live since 2026-12-26

Names that are earned, the owner profile, likes and comments (DEC-042 to DEC-046). Victor confirmed
Proterra's OK in chat. The live database is updated and the site is deployed. Still to do:

- Victor runs `npm run owner:link:live` once for each browser, then tries a heart and a comment. Neither has
  been tried on the live site.

The 150 unused names were released on 2026-12-26, with Victor's OK. 6 were kept.

The first deploy failed because Vercel's free plan allows 12 functions. We are at 12 now (DEC-046).

## Built 2026-12-26, not live yet

Makers can edit, rename and delete their games (DEC-047). Each step with Victor's OK:

1. `npm run db:migrate:live`. It only adds, so the site that is live now keeps working.
2. Push to `main`, which deploys.

Apple Snake was already taken down on the live site, as Victor asked (status `deleted`).

## Not proven yet

- **Real Claude calls.** Gemini has built real games with a real key (DEC-037). Claude has only been
  tested against a scripted stand-in.
- **Real phones.** Checked in Chrome at phone size, not on an iPhone or in Safari.
- **New share pictures in real chat apps.** WhatsApp shows the bet picture (seen on a phone 2026-12-25).
  The new ones, sharing results as an image, and iMessage have not been tried on a phone.

- **Editing a game on a real phone**, with real swipes.
- **The new parts on a real phone.** Checked in Chrome at phone size only.

## Not built

Automatic retry when a finished Forge game fails to start, and a script to promote a Forge game to the main arcade.

## Next step

Put game editing live, then link the first browser, as above. Then add `GEMINI_API_KEY` and `FORGE_MODEL=gemini-helium` in Vercel, redeploy, and make
one game on the live site.
