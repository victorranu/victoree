/** Money is integer cents everywhere (CLAUDE.md rule 4). These are the only conversions. */

/** "$14.00". Pass signed to get "+$14.00" and "−$3.00". */
export function formatCents(cents: number, options: { signed?: boolean } = {}): string {
  if (!Number.isInteger(cents)) throw new Error(`Expected whole cents, got ${cents}`)
  const text = (Math.abs(cents) / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  })
  if (cents < 0) return `−${text}`
  return options.signed && cents > 0 ? `+${text}` : text
}

/** Reads what a person typed as dollars. Returns null when it is not a plain amount. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(cleaned)) return null
  const cents = Math.round(Number(cleaned) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

/** Shares a whole number of cents equally. Leftover cents go to the earliest shares. */
export function splitEvenly(totalCents: number, count: number): number[] {
  if (!Number.isInteger(totalCents) || totalCents < 0 || count < 1) {
    throw new Error(`Cannot split ${totalCents} cents between ${count}`)
  }
  const base = Math.floor(totalCents / count)
  const leftover = totalCents - base * count
  return Array.from({ length: count }, (_, index) => base + (index < leftover ? 1 : 0))
}

/**
 * Rounds fractions that share one denominator to whole cents without losing the total.
 * Each value is numerator / denominator cents. The cents lost to rounding down go to the largest
 * remainders first, then to the earliest entries, so the result is always the same.
 */
export function roundPreservingTotal(numerators: readonly number[], denominator: number): number[] {
  if (!Number.isSafeInteger(denominator) || denominator < 1) {
    throw new Error(`Bad denominator: ${denominator}`)
  }
  if (!numerators.every(Number.isSafeInteger)) {
    throw new Error(`Amounts must be whole numbers: ${numerators.join(', ')}`)
  }
  const total = numerators.reduce((sum, value) => sum + value, 0)
  if (total % denominator !== 0) {
    throw new Error(`Total ${total}/${denominator} is not a whole number of cents`)
  }
  const floors = numerators.map((value) => Math.floor(value / denominator))
  const leftover = total / denominator - floors.reduce((sum, value) => sum + value, 0)
  const order = numerators
    .map((value, index) => ({ index, remainder: value - floors[index] * denominator }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  for (const { index } of order.slice(0, leftover)) floors[index] += 1
  return floors
}

/** "10" or "18.52", the way a person would type it. */
export function plainDollars(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, '')
}
