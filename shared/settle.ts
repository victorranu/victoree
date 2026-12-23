/** Who pays whom. Golf and Poker both settle here and nowhere else (CLAUDE.md rule 4). */

export interface Balance {
  id: string
  /** Positive is owed money, negative owes money */
  cents: number
}

export interface Payment {
  fromId: string
  toId: string
  cents: number
}

/** The exact search looks at every subset of players, so it stops at 2^14. */
const MAX_PLAYERS_FOR_EXACT_SEARCH = 14

/**
 * Largest debtor pays largest creditor until everyone is even. Ported from payout @ 0515381
 * (calculateTransactions), working in whole cents instead of rounded dollars.
 */
function settleGreedy(balances: readonly Balance[]): Payment[] {
  const debtors = balances.filter((b) => b.cents < 0).map((b) => ({ id: b.id, left: -b.cents }))
  const creditors = balances.filter((b) => b.cents > 0).map((b) => ({ id: b.id, left: b.cents }))
  debtors.sort((a, b) => b.left - a.left)
  creditors.sort((a, b) => b.left - a.left)

  const payments: Payment[] = []
  let d = 0
  let c = 0
  while (d < debtors.length && c < creditors.length) {
    const cents = Math.min(debtors[d].left, creditors[c].left)
    payments.push({ fromId: debtors[d].id, toId: creditors[c].id, cents })
    debtors[d].left -= cents
    creditors[c].left -= cents
    if (debtors[d].left === 0) d += 1
    if (creditors[c].left === 0) c += 1
  }
  return payments
}

/**
 * Splits players into as many groups as possible that each add up to zero. A group of k players
 * settles in k - 1 payments, so more groups means fewer payments.
 */
function zeroSumGroups(balances: readonly Balance[]): Balance[][] {
  const size = 1 << balances.length
  const sums = new Float64Array(size)
  const best = new Int8Array(size)
  const cameFrom = new Int8Array(size).fill(-1)
  for (let mask = 1; mask < size; mask += 1) {
    const low = 31 - Math.clz32(mask & -mask)
    sums[mask] = sums[mask & (mask - 1)] + balances[low].cents
    for (let i = 0; i < balances.length; i += 1) {
      if (!(mask & (1 << i))) continue
      const candidate = best[mask ^ (1 << i)]
      if (cameFrom[mask] === -1 || candidate > best[mask]) {
        best[mask] = candidate
        cameFrom[mask] = i
      }
    }
    if (sums[mask] === 0) best[mask] += 1
  }

  const groups: Balance[][] = []
  let current: Balance[] = []
  let mask = size - 1
  while (mask > 0) {
    if (sums[mask] === 0 && current.length > 0) {
      groups.push(current)
      current = []
    }
    const player = cameFrom[mask]
    current.push(balances[player])
    mask ^= 1 << player
  }
  if (current.length > 0) groups.push(current)
  return groups
}

/**
 * The fewest payments that make everyone even.
 * @throws if amounts are not whole cents or do not add up to zero
 */
export function settle(balances: readonly Balance[]): Payment[] {
  for (const { id, cents } of balances) {
    if (!Number.isSafeInteger(cents)) throw new Error(`Player ${id} has a bad balance: ${cents}`)
  }
  const total = balances.reduce((sum, b) => sum + b.cents, 0)
  if (total !== 0) throw new Error(`Balances must add up to zero, but add up to ${total} cents`)

  const active = balances.filter((b) => b.cents !== 0)
  const greedy = settleGreedy(active)
  if (active.length > MAX_PLAYERS_FOR_EXACT_SEARCH) return greedy
  // Keep the original app's answer unless there is a strictly shorter one.
  const grouped = zeroSumGroups(active).flatMap(settleGreedy)
  return grouped.length < greedy.length ? grouped : greedy
}
