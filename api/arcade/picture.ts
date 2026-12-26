import { gameFromRequest } from '../_lib/game-link.js'
import { drawMadeGame, drawScore } from '../_lib/game-picture.js'
import { HttpError, route } from '../_lib/http.js'
import { pngResponse, siteFile } from '../_lib/page.js'
import { fromPng } from '../_lib/picture.js'

/** GET ?game=heat-sink&play=12, ?made=<id>, or ?made=<id>&play=12: the preview picture. */
export const GET = route(async (request) => {
  const game = await gameFromRequest(request)
  if (!game || (game.creator === null && !game.score))
    throw new HttpError(404, 'no_picture', 'There is no picture for that.')
  const file = await siteFile(request, `/share/${game.background}.png`)
  const background = fromPng(Buffer.from(await file.arrayBuffer()))
  return pngResponse(
    game.score
      ? drawScore(background, game.title, game.score.text)
      : drawMadeGame(background, game.title, game.creator!),
  )
})
