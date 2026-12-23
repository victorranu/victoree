import { describe, expect, it } from 'vitest'
import { scoreRound } from '../shared/golf/engine.js'
import { DEFAULT_SETTINGS, type GolfRound } from '../shared/golf/types.js'
import { originalPayout } from './golden/payout-original.js'
import { randomInt, seededRandom } from './random.js'

/**
 * Golden tests (R9, D5.3): the port must match the original payout app. Inputs are typed totals,
 * which is all the original knew about.
 */
interface Case {
  wolfPoints: number[]
  skins: number[]
  unitCents: number
  threePutts: number
  penaltyCents: number
  /** index of the snake holder, or null */
  holder: number | null
}

function runBoth(input: Case) {
  const ids = input.wolfPoints.map((_, index) => index + 1)
  const original = originalPayout({
    players: ids.map((id, i) => ({
      id,
      name: String(id),
      wolfPoints: input.wolfPoints[i],
      skins: input.skins[i],
    })),
    unitPrice: input.unitCents / 100,
    snakeOwnerId: input.holder === null ? 'nobody' : ids[input.holder],
    potTotal: input.threePutts * (input.penaltyCents / 100),
  })
  const round: GolfRound = {
    id: 'golden',
    mode: 'totals',
    players: ids.map((id) => ({ id: String(id), name: String(id) })),
    holes: [],
    totals: Object.fromEntries(
      ids.map((id, i) => [String(id), { wolfPoints: input.wolfPoints[i], skins: input.skins[i] }]),
    ),
    settings: {
      ...DEFAULT_SETTINGS,
      unitCents: input.unitCents,
      snake: {
        isOn: true,
        penaltyCents: input.penaltyCents,
        extraCount: input.threePutts,
        holder: input.holder === null ? 'nobody' : String(ids[input.holder]),
        isExact: false,
      },
    },
  }
  return { original, ported: scoreRound(round), ids }
}

const KNOWN: [string, Case][] = [
  [
    'nothing entered',
    {
      wolfPoints: [0, 0, 0, 0],
      skins: [0, 0, 0, 0],
      unitCents: 100,
      threePutts: 0,
      penaltyCents: 100,
      holder: null,
    },
  ],
  [
    'wolf only',
    {
      wolfPoints: [12, 8, 4, 0],
      skins: [0, 0, 0, 0],
      unitCents: 100,
      threePutts: 0,
      penaltyCents: 100,
      holder: null,
    },
  ],
  [
    'skins only',
    {
      wolfPoints: [0, 0, 0, 0],
      skins: [3, 1, 1, 0],
      unitCents: 100,
      threePutts: 0,
      penaltyCents: 100,
      holder: null,
    },
  ],
  [
    'snake rounds down',
    {
      wolfPoints: [0, 0, 0, 0],
      skins: [0, 0, 0, 0],
      unitCents: 100,
      threePutts: 7,
      penaltyCents: 100,
      holder: 3,
    },
  ],
  [
    'everything',
    {
      wolfPoints: [14, 9, 11, 6],
      skins: [4, 2, 3, 1],
      unitCents: 200,
      threePutts: 7,
      penaltyCents: 100,
      holder: 1,
    },
  ],
  [
    'two players',
    {
      wolfPoints: [5, 2],
      skins: [1, 3],
      unitCents: 50,
      threePutts: 3,
      penaltyCents: 200,
      holder: 0,
    },
  ],
]

describe('golf payouts match the original app', () => {
  it.each(KNOWN)('%s', (_name, input) => {
    const { original, ported, ids } = runBoth(input)
    ids.forEach((id, i) => {
      expect(ported.netCents[id]).toBe(Math.round(original.results[i].totalMoney * 100))
    })
    expect(
      ported.payments.map((p) => ({ from: p.fromId, to: p.toId, amount: p.cents / 100 })),
    ).toEqual(original.transactions)
  })

  it('3,000 random rounds: same money to the cent, never more payments', () => {
    const random = seededRandom(20261222)
    let fewer = 0
    for (let n = 0; n < 3000; n += 1) {
      const count = randomInt(random, 2, 6)
      const { original, ported, ids } = runBoth({
        wolfPoints: Array.from({ length: count }, () => randomInt(random, 0, 30)),
        skins: Array.from({ length: count }, () => randomInt(random, 0, 6)),
        unitCents: [25, 50, 100, 200, 500][randomInt(random, 0, 4)],
        threePutts: randomInt(random, 0, 12),
        penaltyCents: [50, 100, 200][randomInt(random, 0, 2)],
        holder: random() < 0.2 ? null : randomInt(random, 0, count - 1),
      })
      let total = 0
      ids.forEach((id, i) => {
        const cents = ported.netCents[id]
        total += cents
        // The original kept thirds of a cent. The port hands out whole cents, so it may differ by less than one.
        expect(Math.abs(cents - original.results[i].totalMoney * 100)).toBeLessThan(1)
      })
      expect(total).toBe(0)
      expect(ported.payments.length).toBeLessThanOrEqual(ids.length - 1)
      const isWholeCents = original.results.every(
        (r) => Math.abs(r.totalMoney * 100 - Math.round(r.totalMoney * 100)) < 1e-6,
      )
      if (!isWholeCents) continue
      expect(ported.payments.length).toBeLessThanOrEqual(original.transactions.length)
      if (ported.payments.length < original.transactions.length) fewer += 1
    }
    expect(fewer).toBeGreaterThan(0)
  })
})
