import { createHash } from 'node:crypto'
import { getDb } from './db.js'
import { HttpError } from './http.js'

interface Limit {
  max: number
  windowS: number
}

const windowStart = (limit: Limit, nowMs: number) => {
  const nowS = Math.floor(nowMs / 1000)
  return nowS - (nowS % limit.windowS)
}

/**
 * Counts one use against a fixed window.
 * @throws HttpError 429 when the window is full
 */
export async function useLimit(
  key: string,
  limit: Limit,
  nowMs: number,
  message: string,
): Promise<void> {
  const { rows } = await getDb().execute({
    sql: `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
          ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
          RETURNING count`,
    args: [key, windowStart(limit, nowMs)],
  })
  if (Number(rows[0].count) > limit.max) throw new HttpError(429, 'slow_down', message)
}

/** How many uses are left in the current window. */
export async function usesLeft(key: string, limit: Limit, nowMs: number): Promise<number> {
  const { rows } = await getDb().execute({
    sql: 'SELECT count FROM rate_limits WHERE key = ? AND window_start = ?',
    args: [key, windowStart(limit, nowMs)],
  })
  return Math.max(0, limit.max - Number(rows[0]?.count ?? 0))
}

/** Old windows are only bookkeeping, so they are cleared as new devices arrive. */
export async function clearOldLimits(nowMs: number): Promise<void> {
  const twoDaysAgoS = Math.floor(nowMs / 1000) - 2 * 24 * 3600
  await getDb().execute({
    sql: 'DELETE FROM rate_limits WHERE window_start < ?',
    args: [twoDaysAgoS],
  })
}

/** A daily, salted hash. The address itself is never stored (CLAUDE.md rule 8). */
export function ipHash(request: Request, nowMs: number): string {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  const day = new Date(nowMs).toISOString().slice(0, 10)
  return createHash('sha256')
    .update(`${ip}|${day}|${process.env.IP_HASH_SALT ?? ''}`)
    .digest('hex')
    .slice(0, 24)
}
