import { createHash, randomBytes } from 'node:crypto'
import { PLAY_EXPIRES_MS } from '../../../shared/arcade.js'
import { rulesFor } from '../boards.js'
import { LIMITS } from '../config.js'
import { getDb } from '../db.js'
import { json, readJson, requireString, route } from '../http.js'
import { requireDevice } from '../identity.js'
import { useLimit } from '../ratelimit.js'

/** POST { gameId }: starts the server's clock for one run and returns a one-time ticket for it. */
export const POST = route(async (request) => {
  // Long enough that the name is still theirs when the last score this ticket allows comes in.
  const holdS = PLAY_EXPIRES_MS / 1000 + LIMITS.nameHoldS
  const device = await requireDevice(request, holdS)
  const gameId = requireString(await readJson(request), 'gameId', 64)
  await rulesFor(gameId)
  const nowMs = Date.now()
  await useLimit(
    `play:${device.id}`,
    LIMITS.playsPerDevice,
    nowMs,
    'That is a lot of games. Take a short break.',
  )
  const nonce = randomBytes(16).toString('base64url')
  const inserted = await getDb().execute({
    sql: 'INSERT INTO plays (device_id, game_id, nonce_hash, started_at_ms) VALUES (?, ?, ?, ?)',
    args: [device.id, gameId, createHash('sha256').update(nonce).digest('hex'), nowMs],
  })
  return json({ playId: Number(inserted.lastInsertRowid), nonce })
})
