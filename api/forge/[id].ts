import { findForgeGame } from '../_lib/forge-games.js'
import { HttpError, json, route } from '../_lib/http.js'

/** GET /api/forge/<public id>: one game, with the code that runs in the sandbox. */
export const GET = route(async (request) => {
  const publicId = new URL(request.url).pathname.split('/').at(-1) ?? ''
  const game = await findForgeGame(publicId)
  if (!game) throw new HttpError(404, 'no_game', 'That game does not exist, or it was taken down.')
  return json(game)
})
