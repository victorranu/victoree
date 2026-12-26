# Handoff

## Current state (2026-12-26)

- Sweet Victoree is live at <https://www.sweetvictoree.com>, on Vercel with a Turso database. Code is at
  `victorranu/victoree` on GitHub. www.victoreehq.com still serves the site too and should redirect.
- Tour, test results and deployment checklist: `docs/SHOWCASE.md`. Decisions: `DECISIONS.md` to DEC-045.
- Added 2026-12-25: hedging in Odds, and a share picture for every page, game, score and made game. Golf and
  poker results share as an image.
- Removed 2026-12-24: scorecard scanning (DEC-037).
- Added 2026-12-24: Odds as a phone tab, week dates on Home, a "You win" box that sets the stake, `FORGE_MODEL`, Gemini support in Forge (`GEMINI_API_KEY`, `gemini-helium`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`), Lemon Drop as the "Make a game" demo, new name, Heat Sink in the arcade, Lithium Plating layout, clearer result message.
- `npm run dev` now uses the practice database in `.data/`, even though `.env.local` holds the live one.
  Only commands ending in `:live` use the real database (DEC-042).

## Built 2026-12-26, not live yet

Names that are earned, the owner profile, likes and comments (DEC-042 to DEC-045). The live database has not
been changed. In this order, each with Victor's OK:

1. Written OK from data-ai-governance@proterra.com. Public comments and sign-in without Okta go past
   Proterra's app policy.
2. `npm run db:migrate:live`. It only adds, so the site that is live now keeps working.
3. Push to `main`, which deploys.
4. `npm run names:release:live` shows the count. Add `-- --apply` to release them.
5. `npm run owner:link:live` once for each browser.

## Not proven yet

- **Real Claude calls.** Gemini has built real games with a real key (DEC-037). Claude has only been
  tested against a scripted stand-in.
- **Real phones.** Checked in Chrome at phone size, not on an iPhone or in Safari.
- **New share pictures in real chat apps.** WhatsApp shows the bet picture (seen on a phone 2026-12-25).
  The new ones, sharing results as an image, and iMessage have not been tried on a phone.

- **The new parts on a real phone.** Checked in Chrome at phone size only.

## Not built

Automatic retry when a finished Forge game fails to start, and a script to promote a Forge game to the main arcade.

## Next step

The five steps above. Then add `GEMINI_API_KEY` and `FORGE_MODEL=gemini-helium` in Vercel, redeploy, and make
one game on the live site.
