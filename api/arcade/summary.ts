import { CORE_SCORE_RULES } from '../../shared/arcade.js'
import { previousWeekKey, weekAt } from '../../shared/week.js'
import { readBoard, readStanding } from '../_lib/boards.js'
import { json, route } from '../_lib/http.js'
import { findDevice } from '../_lib/identity.js'

/** GET: for Welcome. This week's leader, your best, and last week's winner for each core game. */
export const GET = route(async (request) => {
  const nowMs = Date.now()
  const { weekKey } = weekAt(nowMs)
  const lastWeekKey = previousWeekKey(nowMs)
  const deviceId = (await findDevice(request))?.device.id ?? null
  const games = await Promise.all(
    Object.keys(CORE_SCORE_RULES).map(async (gameId) => {
      const [board, lastBoard, you] = await Promise.all([
        readBoard(gameId, weekKey, deviceId),
        readBoard(gameId, lastWeekKey, deviceId),
        deviceId === null ? null : readStanding(gameId, weekKey, deviceId),
      ])
      return { gameId, leader: board[0] ?? null, lastWinner: lastBoard[0]?.moniker ?? null, you }
    }),
  )
  return json({ weekKey, lastWeekKey, games })
})
