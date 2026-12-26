import type { ForgeGame, ForgeGameSummary, ForgeSpec } from '../../shared/forge.js'
import { FORGE_GAME_ID_PREFIX, FORGE_PUBLIC_ID } from '../../shared/forge.js'
import { OWNER_NEIGHBORHOOD } from '../../shared/neighborhoods.js'
import { getDb } from './db.js'
import { DEMO_CODE, DEMO_PUBLIC_ID, DEMO_SPEC } from './forge-demo.js'

const DEMO: ForgeGame = {
  publicId: DEMO_PUBLIC_ID,
  title: DEMO_SPEC.title,
  creator: OWNER_NEIGHBORHOOD,
  spec: DEMO_SPEC,
  code: DEMO_CODE,
}
const RECENT_COUNT = 8

/** A playable Forge game, or null when it does not exist or was hidden. */
export async function findForgeGame(publicId: string): Promise<ForgeGame | null> {
  if (publicId === DEMO_PUBLIC_ID) return DEMO
  if (!FORGE_PUBLIC_ID.test(publicId)) return null
  const { rows } = await getDb().execute({
    sql: `SELECT g.spec, g.code, d.moniker FROM forge_games g LEFT JOIN devices d ON d.id = g.device_id
          WHERE g.public_id = ? AND g.status = 'ready'`,
    args: [publicId],
  })
  if (rows.length === 0) return null
  const spec = JSON.parse(String(rows[0].spec)) as ForgeSpec
  return {
    publicId,
    title: spec.title,
    creator: String(rows[0].moniker ?? OWNER_NEIGHBORHOOD),
    spec,
    code: String(rows[0].code),
  }
}

/** Newest games that someone has finished at least once, so broken ones never show up, then the demo. */
export async function recentForgeGames(): Promise<ForgeGameSummary[]> {
  const { rows } = await getDb().execute({
    sql: `SELECT g.public_id, g.spec, d.moniker FROM forge_games g LEFT JOIN devices d ON d.id = g.device_id
          WHERE g.status = 'ready'
            AND EXISTS (SELECT 1 FROM bests b WHERE b.game_id = ? || g.public_id AND b.scope = 0)
          ORDER BY g.created_at DESC, g.id DESC LIMIT ?`,
    args: [FORGE_GAME_ID_PREFIX, RECENT_COUNT],
  })
  const made = rows.map((row) => ({
    publicId: String(row.public_id),
    title: (JSON.parse(String(row.spec)) as ForgeSpec).title,
    creator: String(row.moniker ?? OWNER_NEIGHBORHOOD),
  }))
  return [...made, { publicId: DEMO.publicId, title: DEMO.title, creator: DEMO.creator }]
}
