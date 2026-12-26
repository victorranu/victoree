import { formatCents } from '../../shared/money.js'
import {
  betPath,
  formatOdds,
  hedgePath,
  hedgeResult,
  payout,
  type Bet,
  type Hedge,
} from '../../shared/odds.js'
import type { Preview } from '../../shared/previews.js'
import { betFromRequest } from '../_lib/bet-link.js'
import { route } from '../_lib/http.js'
import { pageWithPreview } from '../_lib/page.js'

/** Built from checked numbers, never from the address as typed. */
function betPreview(bet: Bet): Preview {
  const { american, percent } = formatOdds(bet.odds)
  const { profitCents, totalCents } = payout(bet.odds, bet.stakeCents)
  const path = betPath(bet)
  const [, , , odds, stake] = path.split('/')
  return {
    path,
    title: `${american} (${percent}% chance)`,
    text: `Risk ${formatCents(bet.stakeCents)} to win ${formatCents(profitCents)}. Total payout ${formatCents(totalCents)}.`,
    picture: `/api/odds/picture?odds=${odds}&stake=${stake}`,
  }
}

function hedgePreview(hedge: Hedge): Preview {
  const { hitCents, missCents } = hedgeResult(hedge)
  const signed = (cents: number) => formatCents(cents, { signed: true })
  const describe = ({ odds, stakeCents }: Bet) =>
    `${formatCents(stakeCents)} at ${formatOdds(odds).american}`
  const path = hedgePath(hedge)
  const [, , , odds, stake, , otherOdds, otherStake] = path.split('/')
  return {
    path,
    title: `${signed(hitCents)} if it hits, ${signed(missCents)} if it misses`,
    text: `Bet ${describe(hedge.bet)}, hedged with ${describe(hedge.other)}.`,
    picture: `/api/odds/picture?odds=${odds}&stake=${stake}&otherOdds=${otherOdds}&otherStake=${otherStake}`,
  }
}

/** GET /odds/bet/<odds>/<stake>, with /hedge/<odds>/<stake> after it for a hedge. */
export const GET = route(async (request) => {
  const shared = betFromRequest(request)
  const preview = shared && (shared.hedge ? hedgePreview(shared.hedge) : betPreview(shared.bet))
  return pageWithPreview(request, preview)
})
