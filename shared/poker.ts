import { roundPreservingTotal } from './money.js'
import { settle, type Payment } from './settle.js'

/** Cash game ledger (DEC-010). */

export interface PokerPlayer {
  id: string
  name: string
  buyInsCents: number[]
  /** null until the host counts this player out */
  chipsOut: number | null
}

export interface PokerGame {
  players: PokerPlayer[]
  /** rateCents buys rateChips, for example $20 = 2,000 chips */
  rateCents: number
  rateChips: number
  /** Set when the host chose to share a difference of exactly this size. Any later edit voids it. */
  sharedDifference: number | null
}

export interface PokerTotals {
  buyInCents: number
  chipsIn: number
  chipsOut: number
  /** chipsOut minus chipsIn. Zero means the table balances. */
  difference: number
  uncountedIds: string[]
}

export type PokerResult =
  | { status: 'counting'; totals: PokerTotals }
  | { status: 'mismatch'; totals: PokerTotals }
  | {
      status: 'settled'
      totals: PokerTotals
      netCents: Record<string, number>
      payments: Payment[]
    }

export function buyInTotal(player: PokerPlayer): number {
  return player.buyInsCents.reduce((sum, cents) => sum + cents, 0)
}

export function pokerTotals(game: PokerGame): PokerTotals {
  if (!(game.rateCents > 0 && game.rateChips > 0)) {
    throw new Error(`Bad chip rate: ${game.rateCents} cents for ${game.rateChips} chips`)
  }
  const buyInCents = game.players.reduce((sum, player) => sum + buyInTotal(player), 0)
  const chipsOut = game.players.reduce((sum, player) => sum + (player.chipsOut ?? 0), 0)
  // Rounded to a millionth of a chip so that dividing by the rate cannot invent a difference.
  const chipsIn = Math.round((buyInCents * game.rateChips * 1e6) / game.rateCents) / 1e6
  return {
    buyInCents,
    chipsIn,
    chipsOut,
    difference: Math.round((chipsOut - chipsIn) * 1e6) / 1e6,
    uncountedIds: game.players.filter((p) => p.chipsOut === null).map((p) => p.id),
  }
}

/** What each player's chips are worth in cents, always adding up to exactly what was bought. */
function cashOuts(game: PokerGame, totals: PokerTotals): number[] {
  const count = game.players.length
  const chips = game.players.map((player) => player.chipsOut ?? 0)
  // chips * rateCents / rateChips, less an equal share of any difference, over one denominator.
  const surplus = totals.chipsOut * game.rateCents - totals.buyInCents * game.rateChips
  const numerators = chips.map((amount) => amount * game.rateCents * count - surplus)
  return roundPreservingTotal(numerators, game.rateChips * count)
}

export function settlePoker(game: PokerGame): PokerResult {
  const totals = pokerTotals(game)
  if (totals.buyInCents === 0 || totals.uncountedIds.length > 0)
    return { status: 'counting', totals }
  const isShared = game.sharedDifference !== null && game.sharedDifference === totals.difference
  if (totals.difference !== 0 && !isShared) return { status: 'mismatch', totals }

  const values = cashOuts(game, totals)
  const balances = game.players.map((player, index) => ({
    id: player.id,
    cents: values[index] - buyInTotal(player),
  }))
  return {
    status: 'settled',
    totals,
    netCents: Object.fromEntries(balances.map((b) => [b.id, b.cents])),
    payments: settle(balances),
  }
}
