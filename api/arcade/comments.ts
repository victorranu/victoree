import { cleanComment, commentProblem } from '../../shared/comments.js'
import { rulesFor } from '../_lib/boards.js'
import { addComment, areCommentsOn, readComments } from '../_lib/comments.js'
import { LIMITS } from '../_lib/config.js'
import { HttpError, json, readJson, requireString, route } from '../_lib/http.js'
import { findDevice, requireDevice } from '../_lib/identity.js'
import { ipHash, useLimit } from '../_lib/ratelimit.js'
import { refuseBlocked } from '../_lib/social.js'

const MAX_RAW_CHARS = 2000

const refuseWhenOff = async () => {
  if (!(await areCommentsOn()))
    throw new HttpError(403, 'comments_off', 'Comments are off right now.')
}

/** GET ?game=<id>&before=<comment id>: one page of comments, newest first. */
export const GET = route(async (request) => {
  const query = new URL(request.url).searchParams
  const gameId = query.get('game') ?? ''
  const before = query.get('before') ?? String(Number.MAX_SAFE_INTEGER)
  if (!/^\d{1,16}$/.test(before))
    throw new HttpError(400, 'bad_field', '"before" is not a valid position.')
  await refuseWhenOff()
  await rulesFor(gameId)
  const deviceId = (await findDevice(request))?.device.id ?? null
  return json(await readComments(gameId, deviceId, Number(before)))
})

/** POST { gameId, body }: posts right away, under this person's neighborhood name. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  refuseBlocked(device)
  await refuseWhenOff()
  const input = await readJson(request)
  const gameId = requireString(input, 'gameId', 64)
  const body = cleanComment(requireString(input, 'body', MAX_RAW_CHARS))
  const problem = commentProblem(body)
  if (problem) throw new HttpError(422, 'bad_comment', problem)
  await rulesFor(gameId)
  const nowMs = Date.now()
  const message = 'That is a lot of comments. Take a short break.'
  await useLimit(`comment-ip:${ipHash(request, nowMs)}`, LIMITS.commentsPerIp, nowMs, message)
  await useLimit(`comment-day:${device.id}`, LIMITS.commentsPerDay, nowMs, message)
  await useLimit(`comment:${device.id}`, LIMITS.commentsPerDevice, nowMs, message)
  return json(await addComment(gameId, device, body, nowMs))
})
