import { areCommentsOn, countComments } from './comments.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import type { Device } from './identity.js'

/** What people think of a game. Every write checks the person first (DEC-044). */

/** @throws HttpError 403 when Victor has blocked this person */
export function refuseBlocked(device: Device): void {
  if (device.isBlocked)
    throw new HttpError(
      403,
      'blocked',
      'This browser can no longer like, comment, report or change games.',
    )
}

export async function readSocial(gameId: string, deviceId: number | null) {
  const [{ rows }, isOn] = await Promise.all([
    getDb().execute({
      sql: `SELECT COUNT(*) AS likes, COALESCE(SUM(device_id = ?), 0) AS mine FROM likes WHERE game_id = ?`,
      args: [deviceId, gameId],
    }),
    areCommentsOn(),
  ])
  return {
    likes: Number(rows[0].likes),
    isLiked: Number(rows[0].mine) > 0,
    areCommentsOn: isOn,
    comments: isOn ? await countComments(gameId) : 0,
  }
}

/** Says what the heart should be, not "flip it", so sending it twice changes nothing. */
export async function setLiked(
  gameId: string,
  deviceId: number,
  isLiked: boolean,
  nowMs: number,
): Promise<void> {
  await getDb().execute(
    isLiked
      ? {
          sql: 'INSERT OR IGNORE INTO likes (game_id, device_id, created_at) VALUES (?, ?, ?)',
          args: [gameId, deviceId, Math.floor(nowMs / 1000)],
        }
      : { sql: 'DELETE FROM likes WHERE game_id = ? AND device_id = ?', args: [gameId, deviceId] },
  )
}
