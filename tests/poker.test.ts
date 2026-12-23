import { describe, expect, it } from 'vitest'
import { settlePoker, type PokerGame } from '../shared/poker.js'
import { randomInt, seededRandom } from './random.js'

const game = (rows: [string, number[], number | null][], rate = [100, 1]): PokerGame => ({
  players: rows.map(([name, buyInsCents, chipsOut]) => ({ id: name, name, buyInsCents, chipsOut })),
  rateCents: rate[0],
  rateChips: rate[1],
  sharedDifference: null,
})

describe('poker cash game (DEC-010)', () => {
  it('settles a game with rebuys in the fewest payments', () => {
    const result = settlePoker(
      game(
        [
          ['Ana', [2000, 2000], 0],
          ['Ben', [2000], 5000],
          ['Cy', [2000], 1000],
          ['Di', [2000, 2000], 6000],
        ],
        [2000, 2000],
      ),
    )
    expect(result).toMatchObject({
      status: 'settled',
      netCents: { Ana: -4000, Ben: 3000, Cy: -1000, Di: 2000 },
      totals: { buyInCents: 12000, chipsIn: 12000, difference: 0 },
    })
    expect(result.status === 'settled' && result.payments).toHaveLength(3)
  })

  it('waits until everyone is counted', () => {
    const result = settlePoker(
      game([
        ['A', [2000], 10],
        ['B', [2000], null],
      ]),
    )
    expect(result).toMatchObject({ status: 'counting', totals: { uncountedIds: ['B'] } })
  })

  it('stops on a mismatch, and any later edit cancels a shared difference', () => {
    const short = game([
      ['A', [2000], 25],
      ['B', [2000], 12],
    ])
    expect(settlePoker(short)).toMatchObject({ status: 'mismatch', totals: { difference: -3 } })
    short.sharedDifference = -3
    expect(settlePoker(short)).toMatchObject({ status: 'settled', netCents: { A: 650, B: -650 } })
    short.players[0].chipsOut = 24
    expect(settlePoker(short).status).toBe('mismatch')
  })

  it('handles chips worth a fraction of a cent', () => {
    const result = settlePoker(
      game(
        [
          ['A', [2000], 5001],
          ['B', [2000], 2999],
        ],
        [2000, 4000],
      ),
    )
    expect(result).toMatchObject({ status: 'settled', netCents: { A: 501, B: -501 } })
  })

  it('always adds up to zero, for 1,000 random tables', () => {
    const random = seededRandom(5)
    for (let n = 0; n < 1000; n += 1) {
      const rows = Array.from(
        { length: randomInt(random, 2, 9) },
        (_, i): [string, number[], number] => [
          `p${i}`,
          Array.from({ length: randomInt(random, 1, 4) }, () => 1000 * randomInt(random, 1, 5)),
          randomInt(random, 0, 900),
        ],
      )
      const table = game(rows, [1000, randomInt(random, 1, 700)])
      const first = settlePoker(table)
      table.sharedDifference = first.totals.difference
      const result = settlePoker(table)
      if (result.status !== 'settled') throw new Error('expected a settled game')
      expect(Object.values(result.netCents).reduce((a, b) => a + b, 0)).toBe(0)
    }
  })

  it('refuses a missing chip rate', () => {
    expect(() => settlePoker(game([['A', [100], 1]], [0, 1]))).toThrow(/Bad chip rate/)
  })
})
