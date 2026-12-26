import type { ForgeGame, ForgeGameSummary, ForgeSpec } from '../../shared/forge.js'
import { FORGE_GAME_ID_PREFIX, FORGE_PUBLIC_ID, forgeBoardId } from '../../shared/forge.js'
import { OWNER_NEIGHBORHOOD } from '../../shared/neighborhoods.js'
import { getDb } from './db.js'
import type { Device } from './identity.js'
import { DEMO_CODE, DEMO_PUBLIC_ID, DEMO_SPEC } from './forge-demo.js'

const DEMO: ForgeGame = {
  publicId: DEMO_PUBLIC_ID,
  title: DEMO_SPEC.title,
  creator: OWNER_NEIGHBORHOOD,
  spec: DEMO_SPEC,
  code: DEMO_CODE,
  version: 1,
  boardId: forgeBoardId(DEMO_PUBLIC_ID, 1),
}
const RECENT_COUNT = 8

/**
 * A playable Forge game, or null when it does not exist, was hidden or was deleted.
 * Without a version it is the one everyone plays now.
 */
export async function findForgeGame(publicId: string, version?: number): Promise<ForgeGame | null> {
  if (publicId === DEMO_PUBLIC_ID) return (version ?? 1) === 1 ? DEMO : null
  if (!FORGE_PUBLIC_ID.test(publicId)) return null
  const { rows } = await getDb().execute({
    sql: `SELECT d.moniker, p.version, p.spec, p.code
          FROM forge_games g
          LEFT JOIN devices d ON d.id = g.device_id
          JOIN (SELECT id AS game_id, version, spec, code, 1 AS is_live FROM forge_games
                UNION ALL SELECT game_id, version, spec, code, 0 FROM forge_versions) p
            ON p.game_id = g.id AND (p.version = :version OR (:version IS NULL AND p.is_live = 1))
          WHERE g.public_id = :publicId AND g.status = 'ready'
          ORDER BY p.is_live DESC LIMIT 1`,
    args: { publicId, version: version ?? null },
  })
  if (rows.length === 0) return null
  const [row] = rows
  const spec = JSON.parse(String(row.spec)) as ForgeSpec
  return {
    publicId,
    title: spec.title,
    creator: String(row.moniker ?? OWNER_NEIGHBORHOOD),
    spec,
    code: String(row.code),
    version: Number(row.version),
    boardId: forgeBoardId(publicId, Number(row.version)),
  }
}

/** Every game this person made, also ones nobody has finished yet, so a broken one can be fixed. */
export async function gamesMadeBy(device: Device): Promise<ForgeGameSummary[]> {
  const { rows } = await getDb().execute({
    sql: `SELECT public_id, json_extract(spec, '$.title') AS title FROM forge_games
          WHERE device_id = ? AND status = 'ready' ORDER BY id DESC LIMIT 50`,
    args: [device.id],
  })
  return rows.map((row) => ({
    publicId: String(row.public_id),
    title: String(row.title),
    creator: device.moniker,
  }))
}

/** Newest games that someone has finished at least once, so broken ones never show up, then the demo. */
export async function recentForgeGames(): Promise<ForgeGameSummary[]> {
  const { rows } = await getDb().execute({
    sql: `SELECT g.public_id, g.spec, d.moniker FROM forge_games g LEFT JOIN devices d ON d.id = g.device_id
          WHERE g.status = 'ready'
            AND EXISTS (SELECT 1 FROM bests b WHERE b.scope = 0
              AND (b.game_id = :prefix || g.public_id OR b.game_id GLOB :prefix || g.public_id || '@*'))
          ORDER BY g.created_at DESC, g.id DESC LIMIT :count`,
    args: { prefix: FORGE_GAME_ID_PREFIX, count: RECENT_COUNT },
  })
  const made = rows.map((row) => ({
    publicId: String(row.public_id),
    title: (JSON.parse(String(row.spec)) as ForgeSpec).title,
    creator: String(row.moniker ?? OWNER_NEIGHBORHOOD),
  }))
  return [...made, { publicId: DEMO.publicId, title: DEMO.title, creator: DEMO.creator }]
}
