import type { InStatement } from '@libsql/client'
import type { ForgeDraft, ForgeSpec, MakerInfo } from '../../shared/forge.js'
import { forgeBoardId } from '../../shared/forge.js'
import { ALL_TIME } from './boards.js'
import { LIMITS } from './config.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'
import type { Device } from './identity.js'
import { usesLeft } from './ratelimit.js'

/** What the maker of a game can do with it (DEC-047). Everyone else is refused here. */

export const editLimitKey = (device: Device) => `forge-edit:${device.id}`

interface MadeGame {
  id: number
  publicId: string
  version: number
  previousVersion: number | null
  spec: ForgeSpec
  code: string
}

/** This person's own game, or null when it is someone else's, hidden, deleted or not there. */
async function findOwnGame(publicId: string, device: Device): Promise<MadeGame | null> {
  const { rows } = await getDb().execute({
    sql: `SELECT id, version, previous_version, spec, code FROM forge_games
          WHERE public_id = ? AND device_id = ? AND status = 'ready'`,
    args: [publicId, device.id],
  })
  if (rows.length === 0) return null
  const [row] = rows
  return {
    id: Number(row.id),
    publicId,
    version: Number(row.version),
    previousVersion: row.previous_version === null ? null : Number(row.previous_version),
    spec: JSON.parse(String(row.spec)) as ForgeSpec,
    code: String(row.code),
  }
}

/** @throws HttpError 403 for everyone but the maker. Hidden buttons are only tidiness; this is the lock. */
export async function requireOwnGame(publicId: string, device: Device): Promise<MadeGame> {
  const game = await findOwnGame(publicId, device)
  if (!game)
    throw new HttpError(403, 'not_maker', 'Only the person who made this game can do that.')
  return game
}

export async function makerInfo(publicId: string, device: Device): Promise<MakerInfo | null> {
  const game = await findOwnGame(publicId, device)
  if (!game) return null
  const [draft, { rows }, editsLeft] = await Promise.all([
    findDraft(game.id),
    getDb().execute({
      sql: 'SELECT COUNT(*) AS n FROM bests WHERE game_id = ? AND scope = ? AND device_id <> ?',
      args: [forgeBoardId(publicId, game.version), ALL_TIME, device.id],
    }),
    usesLeft(editLimitKey(device), LIMITS.forgeEditsPerDevice, Date.now()),
  ])
  return {
    hasDraft: draft !== null,
    canGoBack: game.previousVersion !== null,
    otherPlayers: Number(rows[0].n),
    editsLeft,
    editsPerDay: LIMITS.forgeEditsPerDevice.max,
  }
}

export async function findDraft(gameId: number): Promise<ForgeDraft | null> {
  const { rows } = await getDb().execute({
    sql: 'SELECT id, change, spec, code FROM forge_drafts WHERE game_id = ?',
    args: [gameId],
  })
  if (rows.length === 0) return null
  const spec = JSON.parse(String(rows[0].spec)) as ForgeSpec
  return {
    id: Number(rows[0].id),
    change: String(rows[0].change),
    title: spec.title,
    spec,
    code: String(rows[0].code),
  }
}

/** Replaces the draft there was. Nothing is saved for a game deleted or hidden in the meantime. */
export async function saveDraft(
  gameId: number,
  change: string,
  made: { spec: ForgeSpec; code: string; model: string },
): Promise<void> {
  const { rowsAffected } = await getDb().execute({
    sql: `INSERT OR REPLACE INTO forge_drafts (game_id, change, spec, code, model, created_at)
          SELECT id, ?, ?, ?, ?, ? FROM forge_games WHERE id = ? AND status = 'ready'`,
    args: [
      change,
      JSON.stringify(made.spec),
      made.code,
      made.model,
      Math.floor(Date.now() / 1000),
      gameId,
    ],
  })
  if (rowsAffected === 0) throw new HttpError(404, 'no_game', 'That game was taken down.')
}

export async function discardDraft(gameId: number): Promise<void> {
  await getDb().execute({ sql: 'DELETE FROM forge_drafts WHERE game_id = ?', args: [gameId] })
}

const keepCurrentVersion = (gameId: number): InStatement => ({
  sql: `INSERT OR IGNORE INTO forge_versions (game_id, version, previous_version, spec, code, model)
        SELECT id, version, previous_version, spec, code, model FROM forge_games WHERE id = ?`,
  args: [gameId],
})

/**
 * Makes the draft the version everyone plays. It gets a new number, and so an empty leaderboard.
 * @param draftId the draft the maker tried, so one made since in another tab never goes out unseen
 */
export async function publishDraft(gameId: number, draftId: number): Promise<void> {
  const isDraft =
    'EXISTS (SELECT 1 FROM forge_drafts f WHERE f.id = :draftId AND f.game_id = :gameId)'
  const args = { gameId, draftId }
  const [, published] = await getDb().batch(
    [
      keepCurrentVersion(gameId),
      {
        sql: `UPDATE forge_games SET
                (spec, code, model) = (SELECT spec, code, model FROM forge_drafts WHERE id = :draftId),
                previous_version = version,
                version = 1 + (SELECT MAX(v.version) FROM forge_versions v WHERE v.game_id = :gameId)
              WHERE id = :gameId AND status = 'ready' AND ${isDraft}`,
        args,
      },
      { sql: 'DELETE FROM forge_drafts WHERE id = :draftId AND game_id = :gameId', args },
    ],
    'write',
  )
  if (published.rowsAffected === 0)
    throw new HttpError(
      409,
      'draft_changed',
      'This draft was changed or used. Open the game again.',
    )
}

/**
 * Brings back the version before this one, with its scores.
 * @param version the one on the maker's screen, so a double tap goes back only once
 */
export async function goBack(gameId: number, version: number): Promise<void> {
  const [, moved] = await getDb().batch(
    [
      keepCurrentVersion(gameId),
      {
        sql: `UPDATE forge_games SET (spec, code, model, version, previous_version) = (
                SELECT v.spec, v.code, v.model, v.version, v.previous_version FROM forge_versions v
                WHERE v.game_id = forge_games.id AND v.version = forge_games.previous_version)
              WHERE id = ? AND version = ? AND previous_version IS NOT NULL AND status = 'ready'`,
        args: [gameId, version],
      },
    ],
    'write',
  )
  if (moved.rowsAffected === 0)
    throw new HttpError(409, 'version_changed', 'There is no version to go back to.')
}

/** The new name counts for every version, so going back does not bring the old one back. */
export async function renameGame(gameId: number, title: string): Promise<void> {
  const rename = (table: string, key: string) => ({
    sql: `UPDATE ${table} SET spec = json_set(spec, '$.title', ?) WHERE ${key} = ?`,
    args: [title, gameId],
  })
  await getDb().batch(
    [
      rename('forge_games', 'id'),
      rename('forge_versions', 'game_id'),
      rename('forge_drafts', 'game_id'),
    ],
    'write',
  )
}

/** Gone from the site for good. The owner page cannot bring it back either. */
export async function deleteGame(gameId: number): Promise<void> {
  await getDb().batch(
    [
      { sql: "UPDATE forge_games SET status = 'deleted' WHERE id = ?", args: [gameId] },
      { sql: 'DELETE FROM forge_drafts WHERE game_id = ?', args: [gameId] },
    ],
    'write',
  )
}
