import { hasAllStrokes, scoreRound } from '../../../shared/golf/engine'
import {
  DEFAULT_SETTINGS,
  emptyHole,
  MAX_PLAYERS,
  type GolfPlayer,
  type GolfRound,
  type GolfSettings,
} from '../../../shared/golf/types'
import { formatCents } from '../../../shared/money'
import { readStored, writeStored } from '../../design/storage'

export const ROUND_KEY = 'vr-golf-round-1'
const DEFAULTS_KEY = 'vr-golf-defaults-1'
const STARTING_PLAYERS = 4

export const newGolfPlayer = (number: number): GolfPlayer => ({
  id: crypto.randomUUID(),
  name: `Player ${number}`,
})

function sameShape(value: unknown, example: unknown): boolean {
  if (typeof example !== 'object' || example === null) return typeof value === typeof example
  if (typeof value !== 'object' || value === null) return false
  return Object.entries(example).every(([key, child]) =>
    sameShape((value as Record<string, unknown>)[key], child),
  )
}

const isSettings = (value: unknown): value is GolfSettings => sameShape(value, DEFAULT_SETTINGS)

export function isGolfRound(value: unknown): value is GolfRound {
  const round = value as GolfRound | null
  return (
    typeof round?.id === 'string' &&
    Array.isArray(round.players) &&
    round.players.length >= 2 &&
    round.players.length <= MAX_PLAYERS &&
    round.players.every((player) => sameShape(player, { id: '', name: '' })) &&
    Array.isArray(round.holes) &&
    (round.holes.length === 9 || round.holes.length === 18) &&
    round.holes.every(
      (hole) =>
        sameShape(hole, emptyHole(1)) &&
        Array.isArray(hole.threePutts) &&
        Array.isArray(hole.flagsticks),
    ) &&
    (round.mode === 'holes' || round.mode === 'totals') &&
    typeof round.totals === 'object' &&
    isSettings(round.settings)
  )
}

/** Prices, points and which games are on carry over. Who holds what does not (DEC-009). */
export function rememberSettings(settings: GolfSettings): void {
  writeStored(DEFAULTS_KEY, {
    ...settings,
    snake: { ...settings.snake, holder: 'auto', extraCount: 0 },
    flagstick: { ...settings.flagstick, holder: 'auto', extraCount: 0 },
  } satisfies GolfSettings)
}

export function newRound(previous?: GolfRound): GolfRound {
  return {
    id: crypto.randomUUID(),
    mode: previous?.mode ?? 'holes',
    players:
      previous?.players ??
      Array.from({ length: STARTING_PLAYERS }, (_, index) => newGolfPlayer(index + 1)),
    holes: Array.from({ length: previous?.holes.length ?? 18 }, (_, index) =>
      emptyHole(index + 1, previous?.holes[index].par),
    ),
    totals: {},
    settings: structuredClone(readStored(DEFAULTS_KEY, isSettings) ?? DEFAULT_SETTINGS),
  }
}

/** The first hole still missing a score, as an index. */
export function currentHoleIndex(round: GolfRound): number {
  const ids = round.players.map((player) => player.id)
  const index = round.holes.findIndex((hole) => !hasAllStrokes(hole, ids))
  return index === -1 ? round.holes.length - 1 : index
}

/** For the Welcome card. */
export function describeSavedRound(): { big: string; line: string } | null {
  const round = readStored(ROUND_KEY, isGolfRound)
  if (!round || round.mode === 'totals') return null
  if (!round.holes.some((hole) => Object.keys(hole.strokes).length > 0)) return null
  const { netCents } = scoreRound(round)
  const leader = round.players.reduce((best, player) =>
    netCents[player.id] > netCents[best.id] ? player : best,
  )
  const lead = netCents[leader.id]
  return {
    big: `Hole ${currentHoleIndex(round) + 1}`,
    line: lead > 0 ? `${leader.name} is up ${formatCents(lead)}.` : 'All square so far.',
  }
}
