/** Betting odds, built around the price of a $1 contract (DEC-007). Exact fractions throughout. */

/** Probability as a whole-number fraction, strictly between 0 and 1. */
export interface Probability {
  num: number
  den: number
}

export type OddsField = 'price' | 'percent' | 'american' | 'decimal' | 'fractional'

const MAX_DECIMAL_PLACES = 6
/** Fractional odds with a bigger denominator than this are shown as the nearest simple fraction. */
const MAX_FRACTION_DENOMINATOR = 100

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

function probability(num: number, den: number): Probability | null {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) return null
  if (num <= 0 || num >= den) return null
  const divisor = gcd(num, den)
  return { num: num / divisor, den: den / divisor }
}

function parseDecimal(text: string): { num: number; den: number } | null {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text)
  if (!match || (!match[1] && !match[2])) return null
  const decimals = (match[2] ?? '').slice(0, MAX_DECIMAL_PLACES)
  return { num: Number(match[1] + decimals), den: 10 ** decimals.length }
}

function parseAmerican(text: string): Probability | null {
  const match = /^([+\-−]?)(.+)$/.exec(text)
  const amount = match && parseDecimal(match[2])
  if (!match || !amount || amount.num < 100 * amount.den) return null
  const hundred = 100 * amount.den
  const isFavorite = match[1] === '-' || match[1] === '−'
  return probability(isFavorite ? amount.num : hundred, amount.num + hundred)
}

function parseFractional(text: string): Probability | null {
  const [left, right, extra] = text.split(/[:/]/)
  const win = parseDecimal(left)
  const risk = right === undefined ? { num: 1, den: 1 } : parseDecimal(right)
  if (!win || !risk || extra !== undefined) return null
  const winPart = win.num * risk.den
  const riskPart = risk.num * win.den
  return probability(riskPart, winPart + riskPart)
}

/**
 * Reads what was typed in one field. Returns null while the text is not a usable value.
 * Price is in cents per $1 contract, so 20 and 20¢ both mean 20%.
 */
export function parseOdds(field: OddsField, raw: string): Probability | null {
  const text = raw.replace(/[\s,%¢$]/g, '')
  if (text === '') return null
  if (field === 'american') return parseAmerican(text)
  if (field === 'fractional') return parseFractional(text)
  const value = parseDecimal(text)
  if (!value) return null
  if (field === 'decimal') return value.num === 0 ? null : probability(value.den, value.num)
  return probability(value.num, value.den * 100)
}

function trimZeros(value: number, places: number): string {
  return String(Number(value.toFixed(places)))
}

/** The nearest fraction with a small denominator, using continued fractions. */
function simplify(num: number, den: number): { num: number; den: number; isExact: boolean } {
  let [prevNum, prevDen, bestNum, bestDen] = [0, 1, 1, 0]
  let [n, d] = [num, den]
  while (d !== 0) {
    const whole = Math.floor(n / d)
    const nextDen = whole * bestDen + prevDen
    if (nextDen > MAX_FRACTION_DENOMINATOR) break
    ;[prevNum, bestNum] = [bestNum, whole * bestNum + prevNum]
    ;[prevDen, bestDen] = [bestDen, nextDen]
    ;[n, d] = [d, n - whole * d]
  }
  return { num: bestNum, den: bestDen, isExact: d === 0 }
}

/** Text for every field. A leading "≈" marks fractional odds that had to be rounded. */
export function formatOdds(p: Probability): Record<OddsField, string> {
  const lose = p.den - p.num
  const percent = trimZeros((p.num / p.den) * 100, 2)
  const isFavorite = p.num >= lose
  const american = Math.round(isFavorite ? (100 * p.num) / lose : (100 * lose) / p.num)
  const fraction = simplify(lose, p.num)
  // Very long shots would simplify to 0 on one side, so fall back to "to 1".
  const fractional =
    fraction.num === 0
      ? `1:${trimZeros(p.num / lose, 0)}`
      : `${fraction.isExact ? '' : '≈'}${fraction.num}:${fraction.den}`
  return {
    price: percent,
    percent,
    american: `${isFavorite ? '−' : '+'}${american}`,
    decimal: (p.den / p.num).toFixed(2),
    fractional,
  }
}

/** What a stake wins, in cents. */
export function payout(
  p: Probability,
  stakeCents: number,
): { profitCents: number; totalCents: number } {
  const profitCents = Math.round((stakeCents * (p.den - p.num)) / p.num)
  return { profitCents, totalCents: profitCents + stakeCents }
}

/**
 * The stake that wins the amount asked for, to the nearest cent. On long odds one cent of stake wins
 * more than one cent, so payout() of this stake can land a little off the amount.
 * Null when the amount is not a win, or is too big to work out to the cent.
 */
export function stakeToWin(p: Probability, winCents: number): number | null {
  const scaled = winCents * p.num
  if (winCents <= 0 || !Number.isSafeInteger(scaled)) return null
  return Math.max(1, Math.round(scaled / (p.den - p.num)))
}

/** A bet that can be saved or put in a link: the odds and the money risked. */
export interface Bet {
  odds: Probability
  stakeCents: number
}

const MAX_STAKE_CENTS = 999_999_999

/** Null when a number is out of range, or the win is too big to work out to the cent. */
export function toBet(num: number, den: number, stakeCents: number): Bet | null {
  const odds = probability(num, den)
  if (!odds || !Number.isSafeInteger(stakeCents)) return null
  if (stakeCents <= 0 || stakeCents > MAX_STAKE_CENTS) return null
  if (!Number.isSafeInteger(stakeCents * odds.den)) return null
  return { odds, stakeCents }
}

/** The link to a bet. The whole bet is in the address, so nothing about it is stored on a server. */
export function betPath({ odds, stakeCents }: Bet): string {
  return `/odds/bet/${odds.num}-${odds.den}/${stakeCents}`
}

/** Reads the two parts of a bet link. Anyone can type one, so anything odd is null. */
export function parseBetLink(oddsPart: string, stakePart: string): Bet | null {
  const match = /^(\d{1,15})-(\d{1,15})$/.exec(oddsPart)
  if (!match || !/^\d{1,9}$/.test(stakePart)) return null
  return toBet(Number(match[1]), Number(match[2]), Number(stakePart))
}

/** A second bet on the opposite side, so exactly one of the two wins. */
export interface Hedge {
  bet: Bet
  other: Bet
}

/** What is made in total, both bets counted, if the first bet wins and if it loses. */
export function hedgeResult({ bet, other }: Hedge): { hitCents: number; missCents: number } {
  return {
    hitCents: payout(bet.odds, bet.stakeCents).profitCents - other.stakeCents,
    missCents: payout(other.odds, other.stakeCents).profitCents - bet.stakeCents,
  }
}

const worstCents = (hedge: Hedge) => {
  const { hitCents, missCents } = hedgeResult(hedge)
  return Math.min(hitCents, missCents)
}

/**
 * The other bet that makes the same either way, which is also the most that can be guaranteed. The
 * exact stake is rarely whole cents, so this picks the neighbor with the better worst case.
 * Null when the amounts are too big to work out to the cent.
 */
export function evenHedge(bet: Bet, otherOdds: Probability): Hedge | null {
  const scaled = payout(bet.odds, bet.stakeCents).totalCents * otherOdds.num
  if (!Number.isSafeInteger(scaled)) return null
  const below = Math.max(1, Math.floor(scaled / otherOdds.den))
  const [low, high] = [below, below + 1].map((stakeCents) => toHedge(bet, otherOdds, stakeCents))
  if (!low || !high) return low
  return worstCents(high) > worstCents(low) ? high : low
}

/** The smallest other bet that wins back the first stake, so a miss costs nothing. */
export function coverHedge(bet: Bet, otherOdds: Probability): Hedge | null {
  const scaled = bet.stakeCents * otherOdds.num
  if (!Number.isSafeInteger(scaled)) return null
  return toHedge(bet, otherOdds, Math.ceil(scaled / (otherOdds.den - otherOdds.num)))
}

export function toHedge(bet: Bet, otherOdds: Probability, stakeCents: number): Hedge | null {
  const other = toBet(otherOdds.num, otherOdds.den, stakeCents)
  return other && { bet, other }
}

/** The link to a hedge: the bet's own link, then the other bet written the same way. */
export function hedgePath({ bet, other }: Hedge): string {
  return `${betPath(bet)}/hedge/${other.odds.num}-${other.odds.den}/${other.stakeCents}`
}
