import { emptyHole, type GolfPlayer, type GolfRound } from './types.js'

/** What the scorecard reader returns. Nothing here touches money until the person confirms it. */

export type Confidence = 'high' | 'low'

export interface ScannedCell {
  hole: number
  /** null when the cell is blank or cannot be read */
  value: number | null
  confidence: Confidence
}

export interface ScannedPlayer {
  name: string
  strokes: ScannedCell[]
  wolfPoints: ScannedCell[]
  /** Holes where this player has a skin marked */
  skinHoles: number[]
}

export interface ScannedCard {
  pars: ScannedCell[]
  players: ScannedPlayer[]
}

export const MAX_STROKES = 20
const MAX_WOLF_POINTS = 50

function isCell(value: unknown): value is ScannedCell {
  if (typeof value !== 'object' || value === null) return false
  const cell = value as Record<string, unknown>
  return (
    Number.isInteger(cell.hole) &&
    (cell.value === null || Number.isInteger(cell.value)) &&
    (cell.confidence === 'high' || cell.confidence === 'low')
  )
}

/** Drops impossible values to blank and marks them for checking, instead of trusting them. */
function cleanCells(cells: unknown, min: number, max: number): ScannedCell[] {
  if (!Array.isArray(cells) || !cells.every(isCell)) {
    throw new Error('The scorecard reader returned cells in an unexpected shape')
  }
  return cells
    .filter((cell) => cell.hole >= 1 && cell.hole <= 18)
    .map((cell) => {
      const isPossible = cell.value === null || (cell.value >= min && cell.value <= max)
      return isPossible
        ? { hole: cell.hole, value: cell.value, confidence: cell.confidence }
        : { hole: cell.hole, value: null, confidence: 'low' as const }
    })
}

/** Checks the reader's answer at the boundary (U3.3). Throws when the shape is wrong. */
export function parseScannedCard(raw: unknown): ScannedCard {
  const card = raw as { pars?: unknown; players?: unknown } | null
  if (!card || !Array.isArray(card.players))
    throw new Error('The scorecard reader returned no players')
  return {
    pars: cleanCells(card.pars, 3, 6),
    players: card.players.slice(0, 8).map((player) => ({
      name: String(player.name ?? '').slice(0, 24),
      strokes: cleanCells(player.strokes, 1, MAX_STROKES),
      wolfPoints: cleanCells(player.wolfPoints, 0, MAX_WOLF_POINTS),
      skinHoles: (Array.isArray(player.skinHoles) ? player.skinHoles : []).filter(
        (hole: unknown) => Number.isInteger(hole) && Number(hole) >= 1 && Number(hole) <= 18,
      ),
    })),
  }
}

function nameScore(scanned: string, name: string): number {
  const a = scanned.trim().toLowerCase()
  const b = name.trim().toLowerCase()
  if (!a || !b) return 0
  if (a === b) return 3
  if (a.startsWith(b) || b.startsWith(a)) return 2
  return a[0] === b[0] ? 1 : 0
}

/** Matches each scanned row to a player in the round, best matches first. null means no match. */
export function matchPlayers(
  scannedNames: readonly string[],
  players: readonly GolfPlayer[],
): (string | null)[] {
  const pairs = scannedNames
    .flatMap((scanned, row) =>
      players.map((player, order) => ({
        row,
        id: player.id,
        order,
        score: nameScore(scanned, player.name),
      })),
    )
    .filter((pair) => pair.score > 0)
    .sort((a, b) => b.score - a.score || a.row - b.row || a.order - b.order)
  const result: (string | null)[] = scannedNames.map(() => null)
  const taken = new Set<string>()
  for (const { row, id } of pairs) {
    if (result[row] !== null || taken.has(id)) continue
    result[row] = id
    taken.add(id)
  }
  return result
}

/**
 * Puts a confirmed card into the round. Blank cells keep whatever was already there.
 * @param assignments player id for each scanned row, or null to skip the row
 */
export function applyScan(
  round: GolfRound,
  card: ScannedCard,
  assignments: readonly (string | null)[],
): GolfRound {
  const scannedHoles = [...card.pars, ...card.players.flatMap((player) => player.strokes)]
  const lastHole = Math.max(
    round.holes.length,
    ...scannedHoles.filter((cell) => cell.value !== null).map((cell) => cell.hole),
  )
  const holeCount = lastHole > 9 ? 18 : 9
  const hasMarkedSkins = card.players.some((player) => player.skinHoles.length > 0)

  const holes = Array.from({ length: holeCount }, (_, index) => {
    const number = index + 1
    const hole = structuredClone(round.holes[index] ?? emptyHole(number))
    hole.par = card.pars.find((cell) => cell.hole === number)?.value ?? hole.par
    card.players.forEach((player, row) => {
      const id = assignments[row]
      if (!id) return
      const strokes = player.strokes.find((cell) => cell.hole === number)?.value
      if (strokes) hole.strokes[id] = strokes
      const points = player.wolfPoints.find((cell) => cell.hole === number)?.value
      if (points !== null && points !== undefined)
        hole.wolfPoints = { ...hole.wolfPoints, [id]: points }
      if (player.skinHoles.includes(number)) hole.skinId = id
    })
    return hole
  })
  const settings = structuredClone(round.settings)
  if (hasMarkedSkins) settings.skins.source = 'manual'
  return { ...round, mode: 'holes', holes, settings }
}
