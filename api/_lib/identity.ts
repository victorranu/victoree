import { createHash, randomBytes } from 'node:crypto'
import type { Row } from '@libsql/client'
import { pacificDayIndex, weekAt } from '../../shared/week.js'
import { LIMITS } from './config.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import { giveName, type NameState } from './names.js'
import { clearOldLimits, ipHash, useLimit } from './ratelimit.js'

const COOKIE_NAME = 'vr_dt'
const TOKEN_HEADER = 'x-vr-device'
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/
const COLUMNS =
  'id, moniker, name_state, visit_count, created_at, last_seen_at, blocked_at, linked_to'

/** The person on the leaderboards. For Victor's linked browsers that is one shared row (DEC-043). */
export interface Person {
  id: number
  moniker: string
  nameState: NameState
  visitCount: number
  createdAt: number
  lastSeenAt: number
  /** May not like, comment or report. */
  isBlocked: boolean
}

export interface Device extends Person {
  /** This browser's own row, which is the person's row unless it is linked. */
  browserId: number
  isOwner: boolean
}

const readPerson = (row: Row): Person => ({
  id: Number(row.id),
  moniker: String(row.moniker),
  nameState: String(row.name_state) as NameState,
  visitCount: Number(row.visit_count),
  createdAt: Number(row.created_at),
  lastSeenAt: Number(row.last_seen_at),
  isBlocked: row.blocked_at !== null,
})

async function readDevice(row: Row): Promise<Device> {
  const browserId = Number(row.id)
  if (row.linked_to === null) return { ...readPerson(row), browserId, isOwner: false }
  const { rows } = await getDb().execute({
    sql: `SELECT ${COLUMNS} FROM devices WHERE id = ?`,
    args: [row.linked_to],
  })
  return { ...readPerson(rows[0]), browserId, isOwner: true }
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

interface Found {
  device: Device
  token: string
}

/** Who is asking, without changing anything. They may be between names, so do not show this one. */
export async function findDevice(request: Request): Promise<Found | null> {
  for (const token of tokensFrom(request)) {
    const { rows } = await getDb().execute({
      sql: `SELECT ${COLUMNS} FROM devices WHERE token_hash = ?`,
      args: [hashToken(token)],
    })
    if (rows.length > 0) return { device: await readDevice(rows[0]), token }
  }
  return null
}

/** Who is asking, with their name held for at least this much longer. Gives one back if it was freed. */
async function holdDevice(request: Request, nowS: number, holdS: number): Promise<Found | null> {
  for (const token of tokensFrom(request)) {
    const hold = () =>
      getDb().execute({
        sql: `UPDATE devices SET held_until = MAX(held_until, ?) WHERE token_hash = ? RETURNING ${COLUMNS}`,
        args: [nowS + holdS, hashToken(token)],
      })
    let { rows } = await hold()
    if (rows.length === 0) continue
    if (rows[0].name_state === 'free' && rows[0].linked_to === null) {
      await giveName(Number(rows[0].id), nowS, holdS)
      rows = (await hold()).rows
    }
    return { device: await readDevice(rows[0]), token }
  }
  return null
}

/**
 * For anything a visitor does. Their name cannot be freed for the next holdS seconds.
 * @throws HttpError 401 when the device has not been given a name yet
 */
export async function requireDevice(
  request: Request,
  holdS: number = LIMITS.nameHoldS,
): Promise<Device> {
  const found = await holdDevice(request, Math.floor(Date.now() / 1000), holdS)
  if (!found)
    throw new HttpError(401, 'no_device', 'Open the site first to get your neighborhood name.')
  return found.device
}

async function createDevice(request: Request, nowMs: number): Promise<Found> {
  await useLimit(
    `newdev:${ipHash(request, nowMs)}`,
    LIMITS.newDevicesPerIp,
    nowMs,
    'Too many new visitors from your network. Try again in an hour.',
  )
  await clearOldLimits(nowMs)
  const nowS = Math.floor(nowMs / 1000)
  const token = randomBytes(16).toString('base64url')
  const inserted = await getDb().execute({
    sql: `INSERT INTO devices (token_hash, moniker, moniker_base, name_state, first_week_key, created_at, last_seen_at)
          VALUES (?, ?, '', 'free', ?, ?, ?) RETURNING id`,
    args: [hashToken(token), `~${hashToken(token)}`, weekAt(nowMs).weekKey, nowS, nowS],
  })
  const id = Number(inserted.rows[0].id)
  await giveName(id, nowS, LIMITS.nameHoldS)
  const { rows } = await getDb().execute({
    sql: `SELECT ${COLUMNS} FROM devices WHERE id = ?`,
    args: [id],
  })
  return { token, device: await readDevice(rows[0]) }
}

/** Recognizes or creates the device and counts the visit when enough time has passed. */
export async function recordVisit(
  request: Request,
  path: string,
  nowMs: number,
): Promise<{ device: Device; token: string; isNew: boolean; weekVisits: number }> {
  const db = getDb()
  const nowS = Math.floor(nowMs / 1000)
  const found = await holdDevice(request, nowS, LIMITS.nameHoldS)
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
    // Coming back on another day makes the name theirs. Staying up past midnight does not.
    const isReturn = isVisit && pacificDayIndex(nowMs) !== pacificDayIndex(device.createdAt * 1000)
    const { rows } = await db.execute({
      sql: `UPDATE devices SET last_seen_at = ?, visit_count = visit_count + ?,
              name_state = CASE WHEN ? AND name_state = 'held' THEN 'returned' ELSE name_state END
            WHERE id = ? RETURNING ${COLUMNS}`,
      args: [nowS, isVisit ? 1 : 0, isReturn ? 1 : 0, device.id],
    })
    Object.assign(device, readPerson(rows[0]))
    if (device.isOwner)
      await db.execute({
        sql: 'UPDATE devices SET last_seen_at = ? WHERE id = ?',
        args: [nowS, device.browserId],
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
