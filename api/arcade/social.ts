import { rulesFor } from '../_lib/boards.js'
import { json, route } from '../_lib/http.js'
import { findDevice } from '../_lib/identity.js'
import { readSocial } from '../_lib/social.js'

/** GET ?game=<id>: how many people like the game, whether this one does, and how many comments it has. */
export const GET = route(async (request) => {
  const gameId = new URL(request.url).searchParams.get('game') ?? ''
  await rulesFor(gameId)
  return json(await readSocial(gameId, (await findDevice(request))?.device.id ?? null))
})
