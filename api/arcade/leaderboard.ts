import { weekAt } from '../../shared/week.js'
import { ALL_TIME, readBoard, readStanding, rulesFor } from '../_lib/boards.js'
import { HttpError, json, route } from '../_lib/http.js'
import { findDevice } from '../_lib/identity.js'

/** GET ?game=<id>&scope=week|all: the top 10 and where this device stands. */
export const GET = route(async (request) => {
  const query = new URL(request.url).searchParams
  const gameId = query.get('game') ?? ''
  const scopeName = query.get('scope')
  if (scopeName !== 'week' && scopeName !== 'all') {
    throw new HttpError(400, 'bad_field', '"scope" must be week or all.')
  }
  await rulesFor(gameId)
  const { weekKey } = weekAt(Date.now())
  const scope = scopeName === 'week' ? weekKey : ALL_TIME
  const deviceId = (await findDevice(request))?.device.id ?? null
  const [rows, you] = await Promise.all([
    readBoard(gameId, scope, deviceId),
    deviceId === null ? null : readStanding(gameId, scope, deviceId),
  ])
  return json({ weekKey, rows, you })
})
