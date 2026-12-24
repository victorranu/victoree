import { betFromRequest } from '../_lib/bet-link.js'
import { drawBet } from '../_lib/bet-picture.js'
import { HttpError, route } from '../_lib/http.js'

/** GET /api/odds/picture?odds=10-37&stake=1000: the preview picture for a shared bet. */
export const GET = route(async (request) => {
  const bet = betFromRequest(request)
  if (!bet) throw new HttpError(404, 'no_bet', 'That bet link is not complete.')
  return new Response(new Uint8Array(drawBet(bet)), {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
  })
})
