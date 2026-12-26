import type { GameComment } from '../../shared/comments.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import type { Device } from './identity.js'
import { earnName } from './names.js'

/** Reports from this many different people hide a comment until Victor looks at it (DEC-045). */
const REPORTS_TO_HIDE = 2
const PAGE_SIZE = 30
const REPORT_COUNT = '(SELECT COUNT(*) FROM comment_reports r WHERE r.comment_id = c.id)'
export const IS_HIDDEN = `(c.reviewed_at IS NULL AND ${REPORT_COUNT} >= ${REPORTS_TO_HIDE})`
const IS_SHOWN = `c.deleted_at IS NULL AND NOT ${IS_HIDDEN}`

export async function areCommentsOn(): Promise<boolean> {
  const { rows } = await getDb().execute("SELECT 1 FROM settings WHERE key = 'comments_off'")
  return rows.length === 0
}

export async function setCommentsOn(isOn: boolean): Promise<void> {
  await getDb().execute(
    isOn
      ? "DELETE FROM settings WHERE key = 'comments_off'"
      : "INSERT OR IGNORE INTO settings (key, value) VALUES ('comments_off', '1')",
  )
}

export async function countComments(gameId: string): Promise<number> {
  const { rows } = await getDb().execute({
    sql: `SELECT COUNT(*) AS n FROM comments c WHERE c.game_id = ? AND ${IS_SHOWN}`,
    args: [gameId],
  })
  return Number(rows[0].n)
}

/** One page, newest first. Pass the last id seen to get the next one. */
export async function readComments(
  gameId: string,
  deviceId: number | null,
  beforeId: number,
): Promise<{ comments: GameComment[]; hasMore: boolean }> {
  const { rows } = await getDb().execute({
    sql: `SELECT c.id, c.body, c.created_at, c.device_id, d.moniker
          FROM comments c JOIN devices d ON d.id = c.device_id
          WHERE c.game_id = ? AND c.id < ? AND ${IS_SHOWN}
          ORDER BY c.id DESC LIMIT ?`,
    args: [gameId, beforeId, PAGE_SIZE + 1],
  })
  const comments = rows.slice(0, PAGE_SIZE).map((row) => ({
    id: Number(row.id),
    moniker: String(row.moniker),
    body: String(row.body),
    createdAtMs: Number(row.created_at) * 1000,
    isYours: Number(row.device_id) === deviceId,
  }))
  return { comments, hasMore: rows.length > PAGE_SIZE }
}

/** Saves the comment, and with it the name of the person who wrote it. */
export async function addComment(
  gameId: string,
  device: Device,
  body: string,
  nowMs: number,
): Promise<GameComment> {
  const createdAtS = Math.floor(nowMs / 1000)
  const [inserted] = await getDb().batch(
    [
      {
        sql: 'INSERT INTO comments (game_id, device_id, body, created_at) VALUES (?, ?, ?, ?) RETURNING id',
        args: [gameId, device.id, body, createdAtS],
      },
      earnName(device.id),
    ],
    'write',
  )
  return {
    id: Number(inserted.rows[0].id),
    moniker: device.moniker,
    body,
    createdAtMs: createdAtS * 1000,
    isYours: true,
  }
}

const notFound = () => new HttpError(404, 'no_comment', 'That comment is already gone.')

/** People delete their own. Victor deletes any. The words are erased, not only hidden. */
export async function deleteComment(id: number, device: Device, nowMs: number): Promise<void> {
  const { rowsAffected } = await getDb().execute({
    sql: `UPDATE comments SET deleted_at = ?, body = ''
          WHERE id = ? AND deleted_at IS NULL AND (device_id = ? OR ?)`,
    args: [Math.floor(nowMs / 1000), id, device.id, device.isOwner ? 1 : 0],
  })
  if (rowsAffected === 0) throw notFound()
}

/** One report per person and comment. Reporting again changes nothing. */
export async function reportComment(id: number, device: Device, nowMs: number): Promise<void> {
  const db = getDb()
  const { rows } = await db.execute({
    sql: `SELECT c.device_id FROM comments c WHERE c.id = ? AND ${IS_SHOWN}`,
    args: [id],
  })
  if (rows.length === 0) throw notFound()
  if (Number(rows[0].device_id) === device.id)
    throw new HttpError(400, 'own_comment', 'That one is yours. You can delete it instead.')
  await db.execute({
    sql: 'INSERT OR IGNORE INTO comment_reports (comment_id, device_id, created_at) VALUES (?, ?, ?)',
    args: [id, device.id, Math.floor(nowMs / 1000)],
  })
}

/** Victor looked at it and it is fine. It shows again, and more reports do not hide it. */
export async function keepComment(id: number, nowMs: number): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE comments SET reviewed_at = ? WHERE id = ? AND deleted_at IS NULL',
    args: [Math.floor(nowMs / 1000), id],
  })
}

const OWNER_LIST_SIZE = 50

/** For the owner page: the ones waiting for a look, then the newest. */
export async function commentsForOwner(ownerId: number) {
  const { rows } = await getDb().execute({
    sql: `SELECT c.id, c.game_id, c.body, c.created_at, c.device_id, d.moniker, d.blocked_at,
            ${REPORT_COUNT} AS reports, ${IS_HIDDEN} AS is_hidden, c.reviewed_at,
            json_extract(g.spec, '$.title') AS made_title
          FROM comments c
          JOIN devices d ON d.id = c.device_id
          LEFT JOIN forge_games g ON 'forge:' || g.public_id = c.game_id
          WHERE c.deleted_at IS NULL
          ORDER BY (c.reviewed_at IS NULL AND ${REPORT_COUNT} > 0) DESC, c.id DESC LIMIT ?`,
    args: [OWNER_LIST_SIZE],
  })
  return rows.map((row) => ({
    id: Number(row.id),
    gameId: String(row.game_id),
    madeTitle: row.made_title === null ? null : String(row.made_title),
    body: String(row.body),
    createdAtMs: Number(row.created_at) * 1000,
    moniker: String(row.moniker),
    authorId: Number(row.device_id) === ownerId ? null : Number(row.device_id),
    isAuthorBlocked: row.blocked_at !== null,
    reports: Number(row.reports),
    isHidden: Number(row.is_hidden) === 1,
    needsReview: row.reviewed_at === null && Number(row.reports) > 0,
  }))
}
