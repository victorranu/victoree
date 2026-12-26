import { requireGame } from '../boards.js'
import { LIMITS } from '../config.js'
import { HttpError, json, readJson, requireString, route } from '../http.js'
import { requireDevice } from '../identity.js'
import { useLimit } from '../ratelimit.js'
import { readSocial, refuseBlocked, setLiked } from '../social.js'

/** POST { gameId, isLiked }: turns this person's heart on or off. A like does not earn a name. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  refuseBlocked(device)
  const body = await readJson(request)
  const gameId = requireString(body, 'gameId', 64)
  if (typeof body.isLiked !== 'boolean')
    throw new HttpError(400, 'bad_field', '"isLiked" must be true or false.')
  await requireGame(gameId)
  const nowMs = Date.now()
  await useLimit(
    `like:${device.id}`,
    LIMITS.likesPerDevice,
    nowMs,
    'That is a lot of hearts. Take a short break.',
  )
  await setLiked(gameId, device.id, body.isLiked, nowMs)
  return json(await readSocial(gameId, device.id))
})
