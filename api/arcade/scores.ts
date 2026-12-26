import { createHash } from 'node:crypto'
import { PLAY_EXPIRES_MS, rejectReason, type SubmittedResult } from '../../shared/arcade.js'
import { weekAt } from '../../shared/week.js'
import { ALL_TIME, readStanding, rulesFor, saveRun } from '../_lib/boards.js'
import { LIMITS } from '../_lib/config.js'
import { getDb } from '../_lib/db.js'
import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import { requireDevice } from '../_lib/identity.js'
import { useLimit } from '../_lib/ratelimit.js'

const MAX_METRICS = 10

function readMetrics(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null
  const entries = Object.entries(value).filter(
    ([key, number]) => key.length <= 20 && Number.isFinite(number),
  )
  return JSON.stringify(Object.fromEntries(entries.slice(0, MAX_METRICS)))
}

/**
 * POST { playId, nonce, result }: checks the run against the server's own clock and the game's
 * limits, then saves it. The browser never decides the week, the rank or whether a score counts.
 */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  const body = await readJson(request)
  const playId = requireNumber(body, 'playId')
  const nonceHash = createHash('sha256')
    .update(requireString(body, 'nonce', 64))
    .digest('hex')
  const raw = (body.result ?? {}) as Record<string, unknown>
  const result: SubmittedResult = {
    score: requireNumber(raw, 'score'),
    durationMs: requireNumber(raw, 'durationMs'),
    tiebreak: raw.tiebreak === undefined ? undefined : requireNumber(raw, 'tiebreak'),
  }
  const nowMs = Date.now()
  await useLimit(
    `score:${device.id}`,
    LIMITS.scoresPerDevice,
    nowMs,
    'That is a lot of scores. Take a short break.',
  )

  const db = getDb()
  // Spending the ticket and checking it is one step, so the same run can never count twice.
  const spent = await db.execute({
    sql: `UPDATE plays SET spent_at_ms = ?
          WHERE id = ? AND nonce_hash = ? AND device_id = ? AND spent_at_ms IS NULL AND started_at_ms > ?
          RETURNING game_id, started_at_ms`,
    args: [nowMs, playId, nonceHash, device.id, nowMs - PLAY_EXPIRES_MS],
  })
  if (spent.rows.length === 0) {
    throw new HttpError(409, 'bad_play', 'That run was already counted or took too long to send.')
  }
  const gameId = String(spent.rows[0].game_id)
  const rules = await rulesFor(gameId)
  const reason = rejectReason(rules, result, nowMs - Number(spent.rows[0].started_at_ms))
  if (reason) throw new HttpError(422, 'bad_score', reason)

  const { weekKey } = weekAt(nowMs)
  const metrics = readMetrics(raw.metrics)
  const { isWeekBest } = await saveRun(
    { playId, deviceId: device.id, gameId, weekKey, result, metrics, nowMs },
    rules,
  )
  const [week, allTime] = await Promise.all([
    readStanding(gameId, weekKey, device.id),
    readStanding(gameId, ALL_TIME, device.id),
  ])
  return json({ playId, isWeekBest, week, allTime })
})
