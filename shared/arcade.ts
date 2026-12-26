/** Score rules the server enforces (CLAUDE.md rule 2). Titles and art live in the game registry. */

export interface ScoreRules {
  /** asc = lower is better */
  direction: 'asc' | 'desc'
  tiebreakDirection?: 'asc' | 'desc'
  scoreMin: number
  scoreMax: number
  isWholeNumber: boolean
  /** Shortest run that can produce this score, in ms. This is what stops instant fake scores. */
  minElapsedMs: (score: number) => number
}

export interface SubmittedResult {
  score: number
  tiebreak?: number
  durationMs: number
}

/** The start request takes time to arrive, so the server clock may start late by this much. */
export const START_LATENCY_ALLOWANCE_MS = 1500
export const PLAY_EXPIRES_MS = 15 * 60_000

const DANGER_OVERLAY_MS = 2000
const CONNECT_CELEBRATION_MS = 1500
const RESULT_OVERLAY_MS = 2000
const RUNAWAY_OVERLAY_MS = 1500
const CELL_CHARGE_MS = 8000 // 0 to 80% at 10% a second

export const CORE_SCORE_RULES: Readonly<Record<string, ScoreRules>> = {
  'dendrite-dodge': {
    direction: 'desc',
    scoreMin: 0,
    scoreMax: 600,
    isWholeNumber: false,
    minElapsedMs: (seconds) => seconds * 1000 + DANGER_OVERLAY_MS,
  },
  'lithium-plating': {
    direction: 'desc',
    scoreMin: 0,
    scoreMax: 60,
    isWholeNumber: true,
    // More than one row a second is not possible: a row takes at least two and a half pieces.
    minElapsedMs: (rows) => rows * 1000 + RESULT_OVERLAY_MS,
  },
  'fast-charger': {
    direction: 'desc',
    tiebreakDirection: 'asc',
    scoreMin: 0,
    scoreMax: 100,
    isWholeNumber: true,
    minElapsedMs: (cells) => cells * CELL_CHARGE_MS + RESULT_OVERLAY_MS,
  },
  'electrolyte-flow': {
    direction: 'asc',
    scoreMin: 1, // a lucky one-tap board would otherwise hold the record forever
    scoreMax: 900,
    isWholeNumber: false,
    minElapsedMs: (seconds) => seconds * 1000 + CONNECT_CELEBRATION_MS,
  },
  'heat-sink': {
    direction: 'desc',
    scoreMin: 0,
    scoreMax: 600,
    isWholeNumber: false,
    minElapsedMs: (seconds) => seconds * 1000 + RUNAWAY_OVERLAY_MS,
  },
}

/** Forge games are invented on the fly, so only loose limits are possible. Their boards are separate. */
export function forgeScoreRules(direction: 'asc' | 'desc'): ScoreRules {
  return {
    direction,
    scoreMin: 0,
    scoreMax: 1_000_000,
    isWholeNumber: false,
    minElapsedMs: () => 1000,
  }
}

/** Why a score cannot be accepted, or null when it is fine. */
export function rejectReason(
  rules: ScoreRules,
  result: SubmittedResult,
  elapsedMs: number,
): string | null {
  const { score, tiebreak, durationMs } = result
  if (!Number.isFinite(score) || score < rules.scoreMin || score > rules.scoreMax) {
    return 'That score is outside the range this game accepts, so it was not saved.'
  }
  if (rules.isWholeNumber && !Number.isInteger(score)) return 'That score is not a whole number.'
  if (rules.tiebreakDirection && !(tiebreak !== undefined && tiebreak >= 0 && tiebreak <= 100)) {
    return 'That run is missing its final offset.'
  }
  const elapsedWithAllowance = elapsedMs + START_LATENCY_ALLOWANCE_MS
  if (elapsedWithAllowance < rules.minElapsedMs(score) || elapsedWithAllowance < durationMs) {
    return 'That run finished faster than the game allows.'
  }
  return null
}

/** Turns any score into "higher is better", so every board sorts the same way. */
export function rankValues(
  rules: ScoreRules,
  result: SubmittedResult,
): { value: number; tb: number } {
  const tiebreak = result.tiebreak ?? 0
  return {
    value: rules.direction === 'desc' ? result.score : -result.score,
    tb:
      rules.tiebreakDirection === undefined
        ? 0
        : rules.tiebreakDirection === 'desc'
          ? tiebreak
          : -tiebreak,
  }
}

const CORE_SCORE_TEXT: Readonly<Record<string, (score: number) => string>> = {
  'dendrite-dodge': (seconds) => `${seconds.toFixed(1)}s`,
  'lithium-plating': (rows) => `${rows * 10} ions`,
  'fast-charger': (cells) => `${cells} ${cells === 1 ? 'cell' : 'cells'}`,
  'electrolyte-flow': (seconds) => `${seconds.toFixed(1)}s`,
  'heat-sink': (seconds) => `${seconds.toFixed(1)}s`,
}

/**
 * A score with its unit, for share pictures. The game definitions hold the same formats, but they
 * are ported files the server cannot load; tests/previews.test.ts keeps the two the same.
 * @throws when there is no such game
 */
export function coreScoreText(gameId: string, score: number): string {
  if (!Object.hasOwn(CORE_SCORE_TEXT, gameId)) throw new Error(`No score text for "${gameId}"`)
  return CORE_SCORE_TEXT[gameId](score)
}
