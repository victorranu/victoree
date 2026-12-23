import { formatCents } from '../../../shared/money'
import { pokerTotals, type PokerGame, type PokerPlayer } from '../../../shared/poker'
import { readStored } from '../../design/storage'

export const POKER_KEY = 'vr-poker-game-1'
export const MAX_POKER_PLAYERS = 12
const STARTING_PLAYERS = 4
const DEFAULT_RATE = { rateCents: 100, rateChips: 100 }

/** The game plus the one-tap buy-in amount. */
export interface SavedPokerGame extends PokerGame {
  buyInCents: number
}

export const newPokerPlayer = (number: number): PokerPlayer => ({
  id: crypto.randomUUID(),
  name: `Player ${number}`,
  buyInsCents: [],
  chipsOut: null,
})

/** A fresh table. Names, chip values and the usual buy-in carry over from the last game. */
export function newPokerGame(previous?: SavedPokerGame): SavedPokerGame {
  const players = previous
    ? previous.players.map((player) => ({ ...player, buyInsCents: [], chipsOut: null }))
    : Array.from({ length: STARTING_PLAYERS }, (_, index) => newPokerPlayer(index + 1))
  return {
    players,
    rateCents: previous?.rateCents ?? DEFAULT_RATE.rateCents,
    rateChips: previous?.rateChips ?? DEFAULT_RATE.rateChips,
    buyInCents: previous?.buyInCents ?? 2000,
    sharedDifference: null,
  }
}

const isPlayer = (value: unknown): value is PokerPlayer => {
  const player = value as PokerPlayer | null
  return (
    typeof player?.id === 'string' &&
    typeof player.name === 'string' &&
    Array.isArray(player.buyInsCents) &&
    player.buyInsCents.every(Number.isSafeInteger) &&
    (player.chipsOut === null || Number.isSafeInteger(player.chipsOut))
  )
}

export function isPokerGame(value: unknown): value is SavedPokerGame {
  const game = value as SavedPokerGame | null
  return (
    Array.isArray(game?.players) &&
    game.players.length >= 2 &&
    game.players.every(isPlayer) &&
    [game.rateCents, game.rateChips, game.buyInCents].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) &&
    (game.sharedDifference === null || Number.isFinite(game.sharedDifference))
  )
}

/** For the Welcome card. */
export function describeSavedGame(): { big: string; line: string } | null {
  const game = readStored(POKER_KEY, isPokerGame)
  if (!game) return null
  const { buyInCents } = pokerTotals(game)
  if (buyInCents === 0) return null
  const count = game.players.filter((player) => player.buyInsCents.length > 0).length
  return {
    big: formatCents(buyInCents).replace(/\.00$/, ''),
    line: `On the table, ${count} players in.`,
  }
}
