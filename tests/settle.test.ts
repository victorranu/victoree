import { describe, expect, it } from 'vitest'
import { formatCents, parseDollars, roundPreservingTotal, splitEvenly } from '../shared/money.js'
import { settle, type Balance } from '../shared/settle.js'
import { randomInt, seededRandom } from './random.js'

const balances = (...cents: number[]): Balance[] =>
  cents.map((value, index) => ({ id: `p${index}`, cents: value }))

function applyPayments(input: Balance[]): number[] {
  const left = new Map(input.map((b) => [b.id, b.cents]))
  for (const { fromId, toId, cents } of settle(input)) {
    expect(cents).toBeGreaterThan(0)
    left.set(fromId, left.get(fromId)! + cents)
    left.set(toId, left.get(toId)! - cents)
  }
  return [...left.values()]
}

/** Slow but obviously right: try every way of splitting players into zero-sum groups. */
function fewestPayments(values: number[]): number {
  const active = values.filter((v) => v !== 0)
  const mostGroups = (rest: number[]): number => {
    if (rest.length === 0) return 0
    let best = -Infinity
    for (let mask = 0; mask < 1 << (rest.length - 1); mask += 1) {
      const group = [rest[0], ...rest.slice(1).filter((_, i) => mask & (1 << i))]
      if (group.reduce((a, b) => a + b, 0) !== 0) continue
      best = Math.max(best, 1 + mostGroups(rest.slice(1).filter((_, i) => !(mask & (1 << i)))))
    }
    return best
  }
  return active.length - mostGroups(active)
}

describe('settle', () => {
  it('pays the largest winner from the largest loser', () => {
    expect(settle(balances(1400, 500, -300, -1600))).toEqual([
      { fromId: 'p3', toId: 'p0', cents: 1400 },
      { fromId: 'p3', toId: 'p1', cents: 200 },
      { fromId: 'p2', toId: 'p1', cents: 300 },
    ])
  })

  it('finds fewer payments than largest-to-largest when they exist', () => {
    // Largest-to-largest needs 4 payments here. {6, -6} and {4, 5, -9} need 3.
    expect(settle(balances(600, 400, 500, -900, -600))).toHaveLength(3)
  })

  it('leaves everyone even, in the fewest payments, for 400 random tables', () => {
    const random = seededRandom(7)
    for (let round = 0; round < 400; round += 1) {
      const cents = Array.from(
        { length: randomInt(random, 1, 6) },
        () => randomInt(random, -6, 6) * 100,
      )
      cents.push(-cents.reduce((a, b) => a + b, 0))
      expect(applyPayments(balances(...cents)).every((left) => left === 0)).toBe(true)
      expect(settle(balances(...cents))).toHaveLength(fewestPayments(cents))
    }
  })

  it('settles a table too big for the exact search', () => {
    const cents = Array.from({ length: 19 }, (_, i) => (i - 9) * 137)
    cents.push(-cents.reduce((a, b) => a + b, 0))
    expect(applyPayments(balances(...cents)).every((left) => left === 0)).toBe(true)
  })

  it('refuses balances that do not add up or are not whole cents', () => {
    expect(() => settle(balances(100, -99))).toThrow(/add up to zero/)
    expect(() => settle(balances(0.5, -0.5))).toThrow(/bad balance/)
  })
})

describe('money', () => {
  it.each([
    ['20', 2000],
    ['$1,250.50', 125050],
    ['.5', 50],
    ['0', 0],
    ['19.99', 1999],
    ['', null],
    ['-5', null],
    ['1.234', null],
    ['abc', null],
    ['1.2.3', null],
  ])('reads %j as %j', (text, cents) => expect(parseDollars(text)).toBe(cents))

  it('formats with signs', () => {
    expect(formatCents(1400, { signed: true })).toBe('+$14.00')
    expect(formatCents(-300, { signed: true })).toBe('−$3.00')
    expect(formatCents(0, { signed: true })).toBe('$0.00')
    expect(formatCents(123456)).toBe('$1,234.56')
  })

  it('splits without losing a cent, earliest players first', () => {
    expect(splitEvenly(100, 3)).toEqual([34, 33, 33])
    expect(splitEvenly(0, 4)).toEqual([0, 0, 0, 0])
  })

  it('rounds fractions without changing the total', () => {
    expect(roundPreservingTotal([200, -100, -100], 3)).toEqual([67, -33, -34])
    expect(() => roundPreservingTotal([1, 1], 3)).toThrow(/whole number of cents/)
  })
})
