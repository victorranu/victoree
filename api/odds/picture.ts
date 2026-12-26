import { betFromRequest } from '../_lib/bet-link.js'
import { drawBet, drawHedge } from '../_lib/bet-picture.js'
import { HttpError, route } from '../_lib/http.js'
import { pngResponse } from '../_lib/page.js'

/** GET /api/odds/picture?odds=10-37&stake=1000: the preview picture for a shared bet or hedge. */
export const GET = route(async (request) => {
  const shared = betFromRequest(request)
  if (!shared) throw new HttpError(404, 'no_bet', 'That bet link is not complete.')
  return pngResponse(shared.hedge ? drawHedge(shared.hedge) : drawBet(shared.bet))
})
