import { requireGame } from '../boards.js'
import { json, route } from '../http.js'
import { findDevice } from '../identity.js'
import { readSocial } from '../social.js'

/** GET ?game=<id>: how many people like the game, whether this one does, and how many comments it has. */
export const GET = route(async (request) => {
  const gameId = new URL(request.url).searchParams.get('game') ?? ''
  await requireGame(gameId)
  return json(await readSocial(gameId, (await findDevice(request))?.device.id ?? null))
})
