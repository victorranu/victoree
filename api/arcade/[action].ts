import * as commentAction from '../_lib/arcade/comment-action.js'
import * as comments from '../_lib/arcade/comments.js'
import * as leaderboard from '../_lib/arcade/leaderboard.js'
import * as like from '../_lib/arcade/like.js'
import * as plays from '../_lib/arcade/plays.js'
import * as scores from '../_lib/arcade/scores.js'
import * as social from '../_lib/arcade/social.js'
import * as summary from '../_lib/arcade/summary.js'
import { HttpError, route } from '../_lib/http.js'

/**
 * Serves /api/arcade/<name>. Vercel's free plan allows 12 functions, and every file in api/ is one,
 * so these addresses share this one (DEC-046).
 */
type Handler = (request: Request) => Promise<Response>
const ADDRESSES: Record<string, { GET?: Handler; POST?: Handler }> = {
  'comment-action': commentAction,
  comments,
  leaderboard,
  like,
  plays,
  scores,
  social,
  summary,
}

const answer = (method: 'GET' | 'POST') =>
  route(async (request) => {
    const name = new URL(request.url).pathname.split('/').at(-1) ?? ''
    if (!Object.hasOwn(ADDRESSES, name)) throw new HttpError(404, 'not_found', 'Not found.')
    const handler = ADDRESSES[name][method]
    if (!handler) throw new HttpError(405, 'bad_method', 'Method not allowed.')
    return handler(request)
  })

export const GET = answer('GET')
export const POST = answer('POST')
