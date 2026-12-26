import { createHash } from 'node:crypto'
import type { InStatement } from '@libsql/client'
import { areCommentsOn, commentsForOwner } from './comments.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import { requireDevice, type Device } from './identity.js'

/** The row that is Alameda Landing. See db/migrations/0006_owner.sql. */
const OWNER_KEY = 'owner'

/**
 * Every owner action starts here (DEC-043). Hidden buttons are only tidiness; this is the lock.
 * @throws HttpError 403 for everyone but a linked browser
 */
export async function requireOwner(request: Request): Promise<Device> {
  const device = await requireDevice(request)
  if (!device.isOwner) throw new HttpError(403, 'not_owner', 'Only the owner can do that.')
  return device
}

async function ownerId(): Promise<number> {
  const { rows } = await getDb().execute({
    sql: 'SELECT id FROM devices WHERE token_hash = ?',
    args: [OWNER_KEY],
  })
  return Number(rows[0].id)
}

/** Moves everything one person did to another, but only if the first is now linked to the second. */
function moveEverything(from: number, to: number): InStatement[] {
  const isLinked = 'EXISTS (SELECT 1 FROM devices d WHERE d.id = :from AND d.linked_to = :to)'
  const args = { from, to }
  return [
    ...['plays', 'scores', 'visits', 'forge_games', 'comments'].map((table) => ({
      sql: `UPDATE ${table} SET device_id = :to WHERE device_id = :from AND ${isLinked}`,
      args,
    })),
    // One best per person and board, so the better one stays.
    {
      sql: `INSERT INTO bests (game_id, scope, device_id, score_id, rank_value, rank_tb, week_key)
            SELECT game_id, scope, :to, score_id, rank_value, rank_tb, week_key FROM bests
            WHERE device_id = :from AND ${isLinked}
            ON CONFLICT (game_id, scope, device_id) DO UPDATE SET
              score_id = excluded.score_id, rank_value = excluded.rank_value,
              rank_tb = excluded.rank_tb, week_key = excluded.week_key
            WHERE (excluded.rank_value, excluded.rank_tb) > (bests.rank_value, bests.rank_tb)`,
      args,
    },
    { sql: `DELETE FROM bests WHERE device_id = :from AND ${isLinked}`, args },
    // A browser that was linked before can hold copies of the same sessions. The newest note stays.
    {
      sql: `INSERT INTO focus_sessions (device_id, client_id, kind, planned_s, actual_s, started_at_ms,
                                        ended_at_ms, note, updated_at_ms)
            SELECT :to, client_id, kind, planned_s, actual_s, started_at_ms, ended_at_ms, note, updated_at_ms
            FROM focus_sessions WHERE device_id = :from AND ${isLinked}
            ON CONFLICT (device_id, client_id) DO UPDATE SET
              note = excluded.note, updated_at_ms = excluded.updated_at_ms
            WHERE excluded.updated_at_ms > focus_sessions.updated_at_ms`,
      args,
    },
    { sql: `DELETE FROM focus_sessions WHERE device_id = :from AND ${isLinked}`, args },
    // One like per person, so a game both liked keeps one.
    {
      sql: `UPDATE OR IGNORE likes SET device_id = :to WHERE device_id = :from AND ${isLinked}`,
      args,
    },
    { sql: `DELETE FROM likes WHERE device_id = :from AND ${isLinked}`, args },
    {
      sql: `UPDATE OR IGNORE comment_reports SET device_id = :to WHERE device_id = :from AND ${isLinked}`,
      args,
    },
    { sql: `DELETE FROM comment_reports WHERE device_id = :from AND ${isLinked}`, args },
    {
      sql: `UPDATE devices SET visit_count = visit_count
              + (SELECT b.visit_count FROM devices b WHERE b.id = :from)
            WHERE id = :to AND ${isLinked}`,
      args,
    },
    { sql: `UPDATE devices SET visit_count = 0 WHERE id = :from AND linked_to = :to`, args },
  ]
}

/**
 * Uses up a private link and makes this browser Alameda Landing. All of it happens, or none of it.
 * @throws HttpError 410 when the link was used, ran out, or never existed
 */
export async function linkBrowser(
  browserId: number,
  code: string,
  label: string,
  nowMs: number,
): Promise<void> {
  const owner = await ownerId()
  const nowS = Math.floor(nowMs / 1000)
  const codeHash = createHash('sha256').update(code).digest('hex')
  const [claimed] = await getDb().batch(
    [
      {
        sql: `UPDATE owner_links SET used_at = ?, used_by = ?
              WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?`,
        args: [nowS, browserId, codeHash, nowS],
      },
      {
        // Only when the statement above used up the link. The browser's own name goes back in the pot.
        sql: `UPDATE devices SET linked_to = ?, linked_at = ?, browser_label = ?,
                former_moniker = CASE WHEN name_state = 'free' THEN former_moniker ELSE moniker END,
                moniker = '~' || id, name_state = 'free'
              WHERE id = ? AND EXISTS (
                SELECT 1 FROM owner_links WHERE code_hash = ? AND used_by = ? AND used_at = ?)`,
        args: [owner, nowS, label, browserId, codeHash, browserId, nowS],
      },
      ...moveEverything(browserId, owner),
    ],
    'write',
  )
  if (claimed.rowsAffected === 0)
    throw new HttpError(
      410,
      'link_over',
      'This link was already used, or its 10 minutes are up. Make a new one.',
    )
}

/** The browser keeps its private ID and gets a neighborhood name again on its next visit. */
export async function unlinkBrowser(browserId: number): Promise<void> {
  await getDb().execute({
    sql: `UPDATE devices SET linked_to = NULL, linked_at = NULL, browser_label = NULL
          WHERE id = ? AND linked_to IS NOT NULL`,
    args: [browserId],
  })
}

/** @throws HttpError 400 for Alameda Landing itself */
export async function setBlocked(deviceId: number, isBlocked: boolean, nowMs: number) {
  if (deviceId === (await ownerId()))
    throw new HttpError(400, 'is_owner', 'You cannot block yourself.')
  await getDb().execute({
    sql: 'UPDATE devices SET blocked_at = ? WHERE id = ?',
    args: [isBlocked ? Math.floor(nowMs / 1000) : null, deviceId],
  })
}

export async function setGameHidden(publicId: string, isHidden: boolean): Promise<void> {
  await getDb().execute({
    sql: "UPDATE forge_games SET status = ? WHERE public_id = ? AND status <> 'deleted'",
    args: [isHidden ? 'hidden' : 'ready', publicId],
  })
}

const LIST_SIZE = 50

/** Everything on the owner page. */
export async function ownerOverview(device: Device) {
  const db = getDb()
  const [browsers, games, blocked, comments, isOn] = await Promise.all([
    db.execute({
      sql: `SELECT id, browser_label, linked_at, last_seen_at FROM devices WHERE linked_to = ?
            ORDER BY linked_at DESC, id DESC`,
      args: [device.id],
    }),
    db.execute({
      sql: `SELECT g.public_id, json_extract(g.spec, '$.title') AS title, g.status, g.device_id,
              d.moniker, d.blocked_at
            FROM forge_games g LEFT JOIN devices d ON d.id = g.device_id
            WHERE g.status <> 'deleted' ORDER BY g.created_at DESC, g.id DESC LIMIT ?`,
      args: [LIST_SIZE],
    }),
    db.execute(
      'SELECT id, moniker FROM devices WHERE blocked_at IS NOT NULL ORDER BY blocked_at DESC',
    ),
    commentsForOwner(device.id),
    areCommentsOn(),
  ])
  return {
    browsers: browsers.rows.map((row) => ({
      id: Number(row.id),
      label: String(row.browser_label),
      linkedAtMs: Number(row.linked_at) * 1000,
      lastSeenAtMs: Number(row.last_seen_at) * 1000,
      isThisOne: Number(row.id) === device.browserId,
    })),
    games: games.rows.map((row) => ({
      publicId: String(row.public_id),
      title: String(row.title),
      isHidden: row.status === 'hidden',
      maker: row.moniker === null ? null : String(row.moniker),
      makerId:
        row.device_id === null || Number(row.device_id) === device.id
          ? null
          : Number(row.device_id),
      isMakerBlocked: row.blocked_at !== null,
    })),
    comments,
    areCommentsOn: isOn,
    blocked: blocked.rows.map((row) => ({ id: Number(row.id), moniker: String(row.moniker) })),
  }
}
