import type { Preview } from '../../shared/previews.js'
import { gameFromRequest, type SharedGame } from '../_lib/game-link.js'
import { route } from '../_lib/http.js'
import { pageWithPreview } from '../_lib/page.js'

function gamePreview({ path, title, creator, score }: SharedGame): Preview {
  const id = path.split('/').at(-1)
  const query = `${creator === null ? 'game' : 'made'}=${id}${score ? `&play=${score.playId}` : ''}`
  const picture = `/api/arcade/picture?${query}`
  if (score) {
    return {
      path: `${path}/score/${score.playId}`,
      title: `${score.text} in ${title}. Beat that.`,
      text: 'It takes about a minute. No sign-up.',
      picture,
    }
  }
  return { path, title, text: `A tiny game by ${creator}. Play it now, no sign-up.`, picture }
}

/** GET /arcade/forge/<id> for a made game, or any game's address with /score/<play> after it. */
export const GET = route(async (request) => {
  const game = await gameFromRequest(request)
  // A score that was never saved falls back to the game itself, which has its own fixed picture.
  const isPlain = game !== null && game.creator === null && game.score === null
  const preview = game && !isPlain ? gamePreview(game) : null
  return pageWithPreview(request, preview)
})
