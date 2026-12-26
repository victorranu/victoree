import {
  CORE_SCORE_RULES,
  forgeScoreRules,
  rankValues,
  type ScoreRules,
  type SubmittedResult,
} from '../../shared/arcade.js'
import { parseForgeBoardId } from '../../shared/forge.js'
import { LIMITS } from './config.js'
import { getDb } from './db.js'
import { findForgeGame } from './forge-games.js'
import { HttpError } from './http.js'
import { earnName } from './names.js'

export const ALL_TIME = 0

export interface BoardRow {
  moniker: string
  visitCount: number
  weekKey: number
  score: number
  tiebreak: number | null
  isYou: boolean
}

export interface Standing {
  rank: number
  score: number
  tiebreak: number | null
}

const noGame = () => new HttpError(404, 'no_game', 'There is no game by that name.')

/**
 * The score rules of one leaderboard. A made game has one for each version (DEC-047).
 * @throws HttpError 404 when there is no such game or version
 */
export async function rulesFor(boardId: string): Promise<ScoreRules> {
  if (Object.hasOwn(CORE_SCORE_RULES, boardId)) return CORE_SCORE_RULES[boardId]
  const made = parseForgeBoardId(boardId)
  const game = made && (await findForgeGame(made.publicId, made.version))
  if (!game) throw noGame()
  return forgeScoreRules(game.spec.direction)
}

/**
 * For likes and comments, which belong to the game and not to one version of it.
 * @throws HttpError 404 when there is no such game
 */
export async function requireGame(gameId: string): Promise<void> {
  if (Object.hasOwn(CORE_SCORE_RULES, gameId)) return
  const made = parseForgeBoardId(gameId)
  if (made?.version !== 1 || !(await findForgeGame(made.publicId))) throw noGame()
}

const optionalNumber = (value: unknown) => (value === null ? null : Number(value))

export async function readBoard(
  gameId: string,
  scope: number,
  deviceId: number | null,
): Promise<BoardRow[]> {
  const { rows } = await getDb().execute({
    sql: `SELECT d.id, d.moniker, d.visit_count, b.week_key, s.score, s.tiebreak
          FROM bests b
          JOIN devices d ON d.id = b.device_id
          JOIN scores s ON s.id = b.score_id
          WHERE b.game_id = ? AND b.scope = ?
          ORDER BY b.rank_value DESC, b.rank_tb DESC, b.score_id ASC
          LIMIT ?`,
    args: [gameId, scope, LIMITS.boardSize],
  })
  return rows.map((row) => ({
    moniker: String(row.moniker),
    visitCount: Number(row.visit_count),
    weekKey: Number(row.week_key),
    score: Number(row.score),
    tiebreak: optionalNumber(row.tiebreak),
    isYou: Number(row.id) === deviceId,
  }))
}

/** This device's best and its place. Equal scores rank by who got there first. */
export async function readStanding(
  gameId: string,
  scope: number,
  deviceId: number,
): Promise<Standing | null> {
  const { rows } = await getDb().execute({
    sql: `SELECT s.score, s.tiebreak, 1 + (
            SELECT COUNT(*) FROM bests o
            WHERE o.game_id = b.game_id AND o.scope = b.scope
              AND (o.rank_value, o.rank_tb, -o.score_id) > (b.rank_value, b.rank_tb, -b.score_id)
          ) AS place
          FROM bests b JOIN scores s ON s.id = b.score_id
          WHERE b.game_id = ? AND b.scope = ? AND b.device_id = ?`,
    args: [gameId, scope, deviceId],
  })
  if (rows.length === 0) return null
  const [row] = rows
  return {
    rank: Number(row.place),
    score: Number(row.score),
    tiebreak: optionalNumber(row.tiebreak),
  }
}

export interface AcceptedRun {
  playId: number
  deviceId: number
  gameId: string
  weekKey: number
  result: SubmittedResult
  metrics: string | null
  nowMs: number
}

/** Saves the run and keeps the device's best for this week and for all time. */
export async function saveRun(
  run: AcceptedRun,
  rules: ScoreRules,
): Promise<{ isWeekBest: boolean }> {
  const { value, tb } = rankValues(rules, run.result)
  const upsertBest = (scope: number) => ({
    sql: `INSERT INTO bests (game_id, scope, device_id, score_id, rank_value, rank_tb, week_key)
          SELECT game_id, ?, device_id, id, rank_value, rank_tb, week_key FROM scores WHERE play_id = ?
          ON CONFLICT (game_id, scope, device_id) DO UPDATE SET
            score_id = excluded.score_id, rank_value = excluded.rank_value,
            rank_tb = excluded.rank_tb, week_key = excluded.week_key
          WHERE (excluded.rank_value, excluded.rank_tb) > (bests.rank_value, bests.rank_tb)`,
    args: [scope, run.playId],
  })
  const [, week] = await getDb().batch(
    [
      {
        sql: `INSERT INTO scores (play_id, device_id, game_id, week_key, score, tiebreak, rank_value,
                                  rank_tb, metrics, duration_ms, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          run.playId,
          run.deviceId,
          run.gameId,
          run.weekKey,
          run.result.score,
          run.result.tiebreak ?? null,
          value,
          tb,
          run.metrics,
          run.result.durationMs,
          Math.floor(run.nowMs / 1000),
        ],
      },
      upsertBest(run.weekKey),
      upsertBest(ALL_TIME),
      earnName(run.deviceId),
    ],
    'write',
  )
  return { isWeekBest: week.rowsAffected > 0 }
}
