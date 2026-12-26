import { coreScoreText } from '../../shared/arcade.js'
import { FORGE_GAME_ID_PREFIX, formatForgeScore, type ForgeGame } from '../../shared/forge.js'
import { PAGE_PREVIEWS } from '../../shared/previews.js'
import { getDb } from './db.js'
import { findForgeGame } from './forge-games.js'

export interface SharedGame {
  /** Path of the game's own page. */
  path: string
  title: string
  /** Name of its background picture in public/share. */
  background: string
  /** Null for a game from the arcade. */
  creator: string | null
  /** A score this server checked and saved, or null when only the game was shared. */
  score: { playId: number; text: string } | null
}

const PATH = /^\/arcade\/(g|forge)\/([^/]+)(?:\/score\/(\d{1,15}))?\/?$/

async function savedScore(gameId: string, playId: number): Promise<number | null> {
  const { rows } = await getDb().execute({
    // A score from an older version of a made game is still a score in that game.
    sql: "SELECT score FROM scores WHERE play_id = ? AND (game_id = ? OR game_id GLOB ? || '@*')",
    args: [playId, gameId, gameId],
  })
  return rows.length === 0 ? null : Number(rows[0].score)
}

/** Reads the game, and the score if there is one, from a shared address or from the query. */
export async function gameFromRequest(request: Request): Promise<SharedGame | null> {
  const { pathname, searchParams } = new URL(request.url)
  const [, kind, id, play] = PATH.exec(pathname) ?? []
  const slug = kind === 'g' ? id : searchParams.get('game')
  const madeId = kind === 'forge' ? id : searchParams.get('made')
  const playId = Number(play ?? searchParams.get('play') ?? NaN)

  const made: ForgeGame | null = madeId ? await findForgeGame(madeId) : null
  const path = made ? `/arcade/forge/${made.publicId}` : `/arcade/g/${slug}`
  const core = made ? undefined : PAGE_PREVIEWS.find((preview) => preview.path === path)
  if (!made && !core) return null

  const gameId = made ? FORGE_GAME_ID_PREFIX + made.publicId : slug!
  const score = Number.isSafeInteger(playId) ? await savedScore(gameId, playId) : null
  const text = (value: number) =>
    made ? formatForgeScore(made.spec, value) : coreScoreText(gameId, value)
  return {
    path,
    title: made?.title ?? core!.title,
    background: made ? 'made-game' : `${slug}-score`,
    creator: made?.creator ?? null,
    score: score === null ? null : { playId, text: text(score) },
  }
}
