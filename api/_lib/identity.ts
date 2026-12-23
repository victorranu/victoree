import { createHash, randomBytes, randomInt } from 'node:crypto'
import { LibsqlError } from '@libsql/client'
import { monikerFor, pickNeighborhood } from '../../shared/monikers.js'
import { weekAt } from '../../shared/week.js'
import { LIMITS } from './config.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import { clearOldLimits, ipHash, useLimit } from './ratelimit.js'

const COOKIE_NAME = 'vr_dt'
const TOKEN_HEADER = 'x-vr-device'
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/
const MAX_NAME_ATTEMPTS = 8
const RANDOM_STEPS = 2 ** 32

export interface Device {
  id: number
  moniker: string
  visitCount: number
  lastSeenAt: number
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** The cookie first, then the browser's own copy, which rescues the name if cookies are cleared. */
function tokensFrom(request: Request): string[] {
  const cookie = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1)
  return [cookie, request.headers.get(TOKEN_HEADER)].filter(
    (token): token is string => typeof token === 'string' && TOKEN_PATTERN.test(token),
  )
}

export async function findDevice(
  request: Request,
): Promise<{ device: Device; token: string } | null> {
  for (const token of tokensFrom(request)) {
    const { rows } = await getDb().execute({
      sql: 'SELECT id, moniker, visit_count, last_seen_at FROM devices WHERE token_hash = ?',
      args: [hashToken(token)],
    })
    if (rows.length === 0) continue
    const [row] = rows
    const device = {
      id: Number(row.id),
      moniker: String(row.moniker),
      visitCount: Number(row.visit_count),
      lastSeenAt: Number(row.last_seen_at),
    }
    return { device, token }
  }
  return null
}

/** @throws HttpError 401 when the device has not been given a name yet */
export async function requireDevice(request: Request): Promise<Device> {
  const found = await findDevice(request)
  if (!found)
    throw new HttpError(401, 'no_device', 'Open the site first to get your neighborhood name.')
  return found.device
}

const isNameTaken = (error: unknown) =>
  error instanceof LibsqlError && error.code.startsWith('SQLITE_CONSTRAINT')

async function createDevice(
  request: Request,
  nowMs: number,
): Promise<{ device: Device; token: string }> {
  await useLimit(
    `newdev:${ipHash(request, nowMs)}`,
    LIMITS.newDevicesPerIp,
    nowMs,
    'Too many new visitors from your network. Try again in an hour.',
  )
  await clearOldLimits(nowMs)
  const db = getDb()
  const nowS = Math.floor(nowMs / 1000)
  const token = randomBytes(16).toString('base64url')
  const { rows } = await db.execute(
    'SELECT moniker_base, COUNT(*) AS n FROM devices GROUP BY moniker_base',
  )
  const used = new Map(rows.map((row) => [String(row.moniker_base), Number(row.n)]))
  const base = pickNeighborhood(used, randomInt(RANDOM_STEPS - 1) / RANDOM_STEPS)

  // Two people can arrive at once and pick the same name, so try the next number when it is taken.
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const moniker = monikerFor(base, (used.get(base) ?? 0) + attempt)
    try {
      const inserted = await db.execute({
        sql: `INSERT INTO devices (token_hash, moniker, moniker_base, first_week_key, created_at, last_seen_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [hashToken(token), moniker, base, weekAt(nowMs).weekKey, nowS, nowS],
      })
      return {
        token,
        device: { id: Number(inserted.lastInsertRowid), moniker, visitCount: 1, lastSeenAt: nowS },
      }
    } catch (error) {
      if (!isNameTaken(error)) throw error
    }
  }
  throw new Error(`Could not find a free name for ${base} after ${MAX_NAME_ATTEMPTS} tries`)
}

/** Recognizes or creates the device and counts the visit when enough time has passed. */
export async function recordVisit(
  request: Request,
  path: string,
  nowMs: number,
): Promise<{ device: Device; token: string; isNew: boolean; weekVisits: number }> {
  const db = getDb()
  const nowS = Math.floor(nowMs / 1000)
  const found = await findDevice(request)
  const { device, token } = found ?? (await createDevice(request, nowMs))
  const isVisit = !found || device.lastSeenAt < nowS - LIMITS.visitGapS
  const { weekKey } = weekAt(nowMs)

  if (isVisit) {
    await db.execute({
      sql: 'INSERT INTO visits (device_id, week_key, at, path) VALUES (?, ?, ?, ?)',
      args: [device.id, weekKey, nowS, path],
    })
  }
  if (found) {
    if (isVisit) device.visitCount += 1
    await db.execute({
      sql: 'UPDATE devices SET last_seen_at = ?, visit_count = visit_count + ? WHERE id = ?',
      args: [nowS, isVisit ? 1 : 0, device.id],
    })
  }
  const { rows } = await db.execute({
    sql: 'SELECT COUNT(*) AS n FROM visits WHERE week_key = ? AND device_id = ?',
    args: [weekKey, device.id],
  })
  return { device, token, isNew: !found, weekVisits: Number(rows[0].n) }
}

export function deviceCookie(token: string, request: Request): string {
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    new URL(request.url).protocol === 'https:'
  const secure = isHttps ? '; Secure' : ''
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${LIMITS.cookieMaxAgeS}${secure}`
}
