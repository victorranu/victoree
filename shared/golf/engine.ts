import { roundPreservingTotal, splitEvenly } from '../money.js'
import { settle, type Payment } from '../settle.js'
import {
  MIN_WOLF_PLAYERS,
  type GolfHole,
  type GolfRound,
  type Holder,
  type WolfOutcome,
  type WolfPoints,
} from './types.js'

/**
 * Golf payouts. Wolf, Skins and Snake formulas are ported from payout @ 0515381 (DEC-011) and
 * checked against the original code in tests/golf-golden.test.ts. Each game adds up to zero cents on
 * its own, so the round does too.
 */

export type PerPlayer = Record<string, number>

export interface WolfHoleResult {
  wolfId: string
  outcome: WolfOutcome | null
  points: PerPlayer
}

export interface PotResult {
  count: number
  potCents: number
  holderId: string | null
  netCents: PerPlayer
}

export interface GolfResult {
  wolfPoints: PerPlayer
  skins: PerPlayer
  wolfCents: PerPlayer
  skinsCents: PerPlayer
  snake: PotResult
  flagstick: PotResult
  netCents: PerPlayer
  payments: Payment[]
}

function forEach(ids: readonly string[], value: (id: string, index: number) => number): PerPlayer {
  return Object.fromEntries(ids.map((id, index) => [id, value(id, index)]))
}

function sum(values: PerPlayer): number {
  return Object.values(values).reduce((total, value) => total + value, 0)
}

const idsOf = (round: GolfRound) => round.players.map((player) => player.id)

export function hasAllStrokes(hole: GolfHole, ids: readonly string[]): boolean {
  return ids.every((id) => hole.strokes[id] > 0)
}

// Wolf ------------------------------------------------------------------------------------------

/** Best ball of each side decides the hole. Null until everyone has a score. */
export function outcomeFromStrokes(
  hole: GolfHole,
  ids: readonly string[],
  wolfSide: readonly string[],
): WolfOutcome | null {
  if (!hasAllStrokes(hole, ids)) return null
  const best = (side: readonly string[]) => Math.min(...side.map((id) => hole.strokes[id]))
  const wolfBest = best(wolfSide)
  const fieldBest = best(ids.filter((id) => !wolfSide.includes(id)))
  if (wolfBest === fieldBest) return 'tie'
  return wolfBest < fieldBest ? 'wolf' : 'field'
}

function wolfAndFieldPoints(
  choice: 'partner' | 'lone' | 'blind',
  outcome: WolfOutcome,
  points: WolfPoints,
): { wolfSide: number; field: number } {
  if (outcome === 'tie') return { wolfSide: points.tie, field: points.tie }
  const [win, loss] = {
    partner: [points.teamWin, points.teamLoss],
    lone: [points.loneWin, points.loneLoss],
    blind: [points.blindWin, points.blindLoss],
  }[choice]
  return outcome === 'wolf' ? { wolfSide: win, field: 0 } : { wolfSide: 0, field: loss }
}

/** Whose turn it is to be wolf. The leftover holes can go to whoever is furthest behind. */
function defaultWolf(round: GolfRound, holeIndex: number, pointsSoFar: PerPlayer): string {
  const ids = idsOf(round)
  const fullRotations = Math.floor(round.holes.length / ids.length) * ids.length
  if (round.settings.wolf.lastHoles === 'trailing' && holeIndex >= fullRotations) {
    return ids.reduce((last, id) => (pointsSoFar[id] < pointsSoFar[last] ? id : last))
  }
  return ids[holeIndex % ids.length]
}

function scoreWolfHole(round: GolfRound, hole: GolfHole, wolfId: string): WolfHoleResult {
  const ids = idsOf(round)
  const none = { wolfId, outcome: null, points: forEach(ids, () => 0) }
  if (hole.wolfPoints) {
    const written = hole.wolfPoints
    return { ...none, points: forEach(ids, (id) => written[id] ?? 0) }
  }
  const { choice, partnerId } = hole.wolf
  if (!choice) return none
  const hasPartner = partnerId !== undefined && partnerId !== wolfId && ids.includes(partnerId)
  if (choice === 'partner' && !hasPartner) return none

  const wolfSide = choice === 'partner' ? [wolfId, partnerId!] : [wolfId]
  const outcome = hole.wolf.outcome ?? outcomeFromStrokes(hole, ids, wolfSide)
  if (!outcome) return none
  const earned = wolfAndFieldPoints(choice, outcome, round.settings.wolf.points)
  return {
    wolfId,
    outcome,
    points: forEach(ids, (id) => (wolfSide.includes(id) ? earned.wolfSide : earned.field)),
  }
}

/** Wolf, winner and points for every hole, in order. */
export function wolfByHole(round: GolfRound): WolfHoleResult[] {
  const ids = idsOf(round)
  const running = forEach(ids, () => 0)
  return round.holes.map((hole, index) => {
    const chosen = hole.wolf.wolfId
    const wolfId = chosen && ids.includes(chosen) ? chosen : defaultWolf(round, index, running)
    const result = scoreWolfHole(round, hole, wolfId)
    for (const id of ids) running[id] += result.points[id]
    return result
  })
}

/** Points minus the group average, times the unit price. */
function wolfCents(points: PerPlayer, ids: readonly string[], unitCents: number): PerPlayer {
  const total = sum(points)
  const numerators = ids.map((id) => (points[id] * ids.length - total) * unitCents)
  const cents = roundPreservingTotal(numerators, ids.length)
  return forEach(ids, (_, index) => cents[index])
}

// Skins -----------------------------------------------------------------------------------------

/** Skins won on each hole: who, and how many (more than one with carryovers). */
export function skinsByHole(round: GolfRound): ({ id: string; count: number } | null)[] {
  const ids = idsOf(round)
  const { source, isCarryover } = round.settings.skins
  let carried = 0
  return round.holes.map((hole) => {
    if (source === 'manual') {
      return hole.skinId && ids.includes(hole.skinId) ? { id: hole.skinId, count: 1 } : null
    }
    if (!hasAllStrokes(hole, ids)) return null
    const low = Math.min(...ids.map((id) => hole.strokes[id]))
    const lowest = ids.filter((id) => hole.strokes[id] === low)
    if (lowest.length > 1) {
      if (isCarryover) carried += 1
      return null
    }
    const count = 1 + carried
    carried = 0
    return { id: lowest[0], count }
  })
}

/** Every skin is paid by everyone else. */
function skinsCents(skins: PerPlayer, ids: readonly string[], unitCents: number): PerPlayer {
  const total = sum(skins)
  return forEach(ids, (id) => (skins[id] * ids.length - total) * unitCents)
}

// Pots: Snake and Flagstick ---------------------------------------------------------------------

function potHolder(holder: Holder, log: readonly string[], ids: readonly string[]): string | null {
  if (holder === 'nobody') return null
  if (holder !== 'auto') return ids.includes(holder) ? holder : null
  return log.at(-1) ?? null
}

function potLog(round: GolfRound, key: 'threePutts' | 'flagsticks'): string[] {
  if (round.mode === 'totals') return []
  const ids = idsOf(round)
  return round.holes.flatMap((hole) => hole[key]).filter((id) => ids.includes(id))
}

/** The last player to three-putt pays the pot, shared by everyone else. */
export function snakeResult(round: GolfRound): PotResult {
  const ids = idsOf(round)
  const { isOn, penaltyCents, holder, extraCount, isExact } = round.settings.snake
  const log = potLog(round, 'threePutts')
  const count = log.length + extraCount
  const potCents = count * penaltyCents
  const holderId = potHolder(holder, log, ids)
  const base = { count, potCents, holderId, netCents: forEach(ids, () => 0) }
  if (!isOn || !holderId || potCents === 0) return base

  const others = ids.filter((id) => id !== holderId)
  // The original rule rounds each share down to a whole dollar, and the holder pays only that.
  const wholeDollarShare = Math.floor(potCents / others.length / 100) * 100
  const shares = isExact ? splitEvenly(potCents, others.length) : others.map(() => wholeDollarShare)
  const paid = shares.reduce((total, cents) => total + cents, 0)
  return {
    ...base,
    netCents: forEach(ids, (id) => (id === holderId ? -paid : shares[others.indexOf(id)])),
  }
}

/** The last player to earn a flagstick wins the pot (DEC-008). */
export function flagstickResult(round: GolfRound): PotResult {
  const ids = idsOf(round)
  const { isOn, unitCents, holder, extraCount, funding } = round.settings.flagstick
  const log = potLog(round, 'flagsticks')
  const count = log.length + extraCount
  const potCents = count * unitCents * (funding === 'everyone' ? ids.length : 1)
  const holderId = potHolder(holder, log, ids)
  const base = { count, potCents, holderId, netCents: forEach(ids, () => 0) }
  if (!isOn || !holderId || potCents === 0) return base

  const paidIn = splitEvenly(potCents, ids.length)
  return {
    ...base,
    netCents: forEach(ids, (id, index) => (id === holderId ? potCents : 0) - paidIn[index]),
  }
}

// The whole round -------------------------------------------------------------------------------

function wolfTotals(round: GolfRound, ids: readonly string[]): PerPlayer {
  if (!round.settings.wolf.isOn) return forEach(ids, () => 0)
  if (round.mode === 'totals') return forEach(ids, (id) => round.totals[id]?.wolfPoints ?? 0)
  if (ids.length < MIN_WOLF_PLAYERS) return forEach(ids, () => 0)
  const holes = wolfByHole(round)
  return forEach(ids, (id) => holes.reduce((total, hole) => total + hole.points[id], 0))
}

function skinTotals(round: GolfRound, ids: readonly string[]): PerPlayer {
  if (!round.settings.skins.isOn) return forEach(ids, () => 0)
  if (round.mode === 'totals') return forEach(ids, (id) => round.totals[id]?.skins ?? 0)
  const holes = skinsByHole(round)
  return forEach(ids, (id) =>
    holes.reduce((total, skin) => total + (skin?.id === id ? skin.count : 0), 0),
  )
}

export function scoreRound(round: GolfRound): GolfResult {
  const ids = idsOf(round)
  if (ids.length < 2) throw new Error(`A round needs at least 2 players, got ${ids.length}`)
  const { unitCents } = round.settings
  const points = wolfTotals(round, ids)
  const skins = skinTotals(round, ids)
  const wolf = wolfCents(points, ids, unitCents)
  const skin = skinsCents(skins, ids, unitCents)
  const snake = snakeResult(round)
  const flagstick = flagstickResult(round)
  const netCents = forEach(
    ids,
    (id) => wolf[id] + skin[id] + snake.netCents[id] + flagstick.netCents[id],
  )
  return {
    wolfPoints: points,
    skins,
    wolfCents: wolf,
    skinsCents: skin,
    snake,
    flagstick,
    netCents,
    payments: settle(ids.map((id) => ({ id, cents: netCents[id] }))),
  }
}

/** Records putts and keeps the three-putt log in step with them. */
export function withPutts(hole: GolfHole, playerId: string, putts: number | null): GolfHole {
  const nextPutts = { ...hole.putts }
  if (putts === null) delete nextPutts[playerId]
  else nextPutts[playerId] = putts
  const isThreePutt = putts !== null && putts >= 3
  const wasLogged = hole.threePutts.includes(playerId)
  const threePutts = isThreePutt
    ? wasLogged
      ? hole.threePutts
      : [...hole.threePutts, playerId]
    : hole.threePutts.filter((id) => id !== playerId)
  return { ...hole, putts: nextPutts, threePutts }
}
