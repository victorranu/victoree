import { describe, expect, it } from 'vitest'
import {
  flagstickResult,
  scoreRound,
  skinsByHole,
  snakeResult,
  withPutts,
  wolfByHole,
} from '../shared/golf/engine.js'
import { applyScan, matchPlayers, parseScannedCard } from '../shared/golf/scan.js'
import { DEFAULT_SETTINGS, emptyHole, type GolfHole, type GolfRound } from '../shared/golf/types.js'
import { randomInt, seededRandom } from './random.js'

const NAMES = ['Victor', 'Raj', 'Sam', 'Dev']

function makeRound(holeCount = 18, playerCount = 4): GolfRound {
  return {
    id: 'r',
    mode: 'holes',
    players: NAMES.slice(0, playerCount).map((name) => ({ id: name[0], name })),
    holes: Array.from({ length: holeCount }, (_, i) => emptyHole(i + 1)),
    totals: {},
    settings: structuredClone(DEFAULT_SETTINGS),
  }
}
const strokes = (V: number, R: number, S: number, D: number) => ({ V, R, S, D })
const setHole = (round: GolfRound, index: number, change: Partial<GolfHole>) => {
  round.holes[index] = { ...round.holes[index], ...change }
}

describe('Wolf, hole by hole (DEC-009)', () => {
  it('rotates in tee order and can be overridden', () => {
    const round = makeRound()
    setHole(round, 1, { wolf: { wolfId: 'D' } })
    expect(
      wolfByHole(round)
        .slice(0, 5)
        .map((h) => h.wolfId),
    ).toEqual(['V', 'D', 'S', 'D', 'V'])
  })

  it.each([
    [
      'partner wins',
      { choice: 'partner', partnerId: 'R' },
      strokes(5, 3, 4, 4),
      { V: 2, R: 2, S: 0, D: 0 },
    ],
    [
      'partner loses',
      { choice: 'partner', partnerId: 'R' },
      strokes(5, 4, 3, 6),
      { V: 0, R: 0, S: 3, D: 3 },
    ],
    [
      'partner ties',
      { choice: 'partner', partnerId: 'R' },
      strokes(4, 5, 4, 6),
      { V: 0, R: 0, S: 0, D: 0 },
    ],
    ['lone wins', { choice: 'lone' }, strokes(3, 4, 4, 4), { V: 4, R: 0, S: 0, D: 0 }],
    ['lone loses', { choice: 'lone' }, strokes(5, 4, 5, 5), { V: 0, R: 1, S: 1, D: 1 }],
    ['blind wins', { choice: 'blind' }, strokes(3, 4, 4, 4), { V: 6, R: 0, S: 0, D: 0 }],
    ['blind loses', { choice: 'blind' }, strokes(5, 4, 5, 5), { V: 0, R: 2, S: 2, D: 2 }],
    [
      'manual winner beats strokes',
      { choice: 'lone', outcome: 'wolf' },
      strokes(9, 4, 4, 4),
      { V: 4, R: 0, S: 0, D: 0 },
    ],
    [
      'manual winner needs no strokes',
      { choice: 'lone', outcome: 'field' },
      {},
      { V: 0, R: 1, S: 1, D: 1 },
    ],
    ['no choice yet', {}, strokes(3, 4, 4, 4), { V: 0, R: 0, S: 0, D: 0 }],
    [
      'partner not picked yet',
      { choice: 'partner' },
      strokes(3, 4, 4, 4),
      { V: 0, R: 0, S: 0, D: 0 },
    ],
  ] as const)('%s', (_name, wolf, holeStrokes, points) => {
    const round = makeRound()
    setHole(round, 0, { wolf: { ...wolf }, strokes: { ...holeStrokes } })
    expect(wolfByHole(round)[0].points).toEqual(points)
  })

  it('uses point values set in the app', () => {
    const round = makeRound()
    round.settings.wolf.points = { ...round.settings.wolf.points, loneWin: 10, tie: 1 }
    setHole(round, 0, { wolf: { choice: 'lone' }, strokes: strokes(3, 4, 4, 4) })
    setHole(round, 1, { wolf: { choice: 'lone' }, strokes: strokes(4, 4, 4, 4) })
    const [first, second] = wolfByHole(round)
    expect(first.points.V).toBe(10)
    expect(second.points).toEqual({ V: 1, R: 1, S: 1, D: 1 })
  })

  it('gives the last holes to the player furthest behind when asked', () => {
    const round = makeRound()
    round.settings.wolf.lastHoles = 'trailing'
    setHole(round, 0, { wolf: { choice: 'lone', outcome: 'field' } }) // R, S, D score 1. V is last.
    setHole(round, 16, { wolf: { choice: 'lone', outcome: 'wolf' } }) // V wins 4. Now R, S, D tie.
    const holes = wolfByHole(round)
    expect(holes[15].wolfId).toBe('D')
    expect(holes[16].wolfId).toBe('V')
    expect(holes[17].wolfId).toBe('R')
  })
})

describe('Skins', () => {
  it('goes to the lowest unique score, once everyone has one', () => {
    const round = makeRound(9)
    setHole(round, 0, { strokes: strokes(3, 4, 4, 5) })
    setHole(round, 1, { strokes: strokes(4, 4, 5, 5) })
    setHole(round, 2, { strokes: { V: 3 } })
    expect(skinsByHole(round).slice(0, 3)).toEqual([{ id: 'V', count: 1 }, null, null])
  })

  it('carries ties over only when asked', () => {
    const round = makeRound(9)
    setHole(round, 0, { strokes: strokes(4, 4, 5, 5) })
    setHole(round, 1, { strokes: strokes(4, 4, 5, 5) })
    setHole(round, 2, { strokes: strokes(4, 5, 5, 3) })
    expect(skinsByHole(round)[2]).toEqual({ id: 'D', count: 1 })
    round.settings.skins.isCarryover = true
    expect(skinsByHole(round)[2]).toEqual({ id: 'D', count: 3 })
  })

  it('can be entered by hand', () => {
    const round = makeRound(9)
    round.settings.skins.source = 'manual'
    setHole(round, 0, { strokes: strokes(3, 4, 4, 5), skinId: 'R' })
    setHole(round, 1, { strokes: strokes(3, 4, 4, 5), skinId: 'none' })
    expect(skinsByHole(round).slice(0, 2)).toEqual([{ id: 'R', count: 1 }, null])
  })
})

describe('Snake', () => {
  it('counts three-putts from putts and gives the snake to the last one', () => {
    const round = makeRound(9)
    round.settings.snake.isOn = true
    round.holes[0] = withPutts(round.holes[0], 'V', 3)
    round.holes[4] = withPutts(withPutts(round.holes[4], 'S', 4), 'R', 3)
    expect(snakeResult(round)).toMatchObject({
      count: 3,
      holderId: 'R',
      netCents: { V: 100, R: -300, S: 100, D: 100 },
    })
    round.holes[4] = withPutts(round.holes[4], 'R', 2)
    expect(snakeResult(round).holderId).toBe('S')
  })

  it('can be exact to the cent, and is nothing when off', () => {
    const round = makeRound(9)
    round.settings.snake = {
      isOn: true,
      penaltyCents: 100,
      holder: 'D',
      extraCount: 7,
      isExact: true,
    }
    expect(snakeResult(round).netCents).toEqual({ V: 234, R: 233, S: 233, D: -700 })
    round.settings.snake.isOn = false
    expect(snakeResult(round).netCents).toEqual({ V: 0, R: 0, S: 0, D: 0 })
  })
})

describe('Flagstick (DEC-008)', () => {
  const played = (funding: 'split' | 'everyone') => {
    const round = makeRound(9)
    round.settings.flagstick = {
      isOn: true,
      unitCents: 100,
      holder: 'auto',
      extraCount: 0,
      funding,
    }
    setHole(round, 0, { flagsticks: ['V'] })
    setHole(round, 3, { flagsticks: ['D', 'R'] })
    return flagstickResult(round)
  }
  it('Split: the pot is shared by all, last one takes it', () => {
    expect(played('split')).toEqual({
      count: 3,
      potCents: 300,
      holderId: 'R',
      netCents: { V: -75, R: 225, S: -75, D: -75 },
    })
  })
  it('Everyone pays: each flagstick costs every player a unit', () => {
    expect(played('everyone')).toEqual({
      count: 3,
      potCents: 1200,
      holderId: 'R',
      netCents: { V: -300, R: 900, S: -300, D: -300 },
    })
  })
  it('gives leftover cents to the earliest in tee order and stays at zero', () => {
    const round = makeRound(9, 3)
    round.settings.flagstick = {
      isOn: true,
      unitCents: 100,
      holder: 'S',
      extraCount: 1,
      funding: 'split',
    }
    expect(flagstickResult(round).netCents).toEqual({ V: -34, R: -33, S: 67 })
  })
})

describe('the whole round', () => {
  it('a full 18 with every game settles by hand-worked numbers', () => {
    const round = makeRound(18)
    round.settings.wolf.points.loneWin = 5
    round.settings.snake.isOn = true
    round.settings.flagstick.isOn = true
    round.holes.forEach((hole) => (hole.strokes = strokes(4, 4, 4, 4)))
    setHole(round, 0, { strokes: strokes(3, 4, 4, 4), wolf: { choice: 'lone' } }) // V +5, V skin
    setHole(round, 1, { strokes: strokes(4, 5, 3, 5), wolf: { choice: 'partner', partnerId: 'S' } }) // R, S +2, S skin
    setHole(round, 2, { threePutts: ['D'], flagsticks: ['V'] })
    setHole(round, 17, { threePutts: ['R', 'V', 'D'], flagsticks: ['S'] })
    const result = scoreRound(round)
    // Wolf 5, 2, 2, 0: average 2.25. Skins 1, 0, 1, 0: owns x 4 less 2.
    expect(result.wolfCents).toEqual({ V: 275, R: -25, S: -25, D: -225 })
    expect(result.skinsCents).toEqual({ V: 200, R: -200, S: 200, D: -200 })
    // Snake pot $4: floor(4 / 3) = $1 each, D pays $3. Flagstick pot $2, S wins: 0.50 each.
    expect(result.snake.netCents).toEqual({ V: 100, R: 100, S: 100, D: -300 })
    expect(result.flagstick.netCents).toEqual({ V: -50, R: -50, S: 150, D: -50 })
    expect(result.netCents).toEqual({ V: 525, R: -175, S: 425, D: -775 })
    expect(result.payments).toEqual([
      { fromId: 'D', toId: 'V', cents: 525 },
      { fromId: 'D', toId: 'S', cents: 250 },
      { fromId: 'R', toId: 'S', cents: 175 },
    ])
  })

  it('always adds up to zero, for 1,000 random rounds with every setting', () => {
    const random = seededRandom(99)
    const pick = <T>(items: readonly T[]) => items[randomInt(random, 0, items.length - 1)]
    for (let n = 0; n < 1000; n += 1) {
      const round = makeRound(pick([9, 18]), randomInt(random, 2, 4))
      const ids = round.players.map((p) => p.id)
      round.settings.unitCents = pick([25, 33, 100, 175])
      round.settings.wolf.lastHoles = pick(['rotate', 'trailing'])
      round.settings.skins.isCarryover = random() < 0.5
      round.settings.snake = {
        isOn: true,
        penaltyCents: pick([50, 125]),
        holder: 'auto',
        extraCount: randomInt(random, 0, 2),
        isExact: random() < 0.5,
      }
      round.settings.flagstick = {
        isOn: true,
        unitCents: pick([100, 77]),
        holder: 'auto',
        extraCount: 0,
        funding: pick(['split', 'everyone']),
      }
      for (const hole of round.holes) {
        for (const id of ids) hole.strokes[id] = randomInt(random, 2, 7)
        hole.wolf = { choice: pick(['partner', 'lone', 'blind']), partnerId: pick(ids) }
        if (random() < 0.3) hole.threePutts = [pick(ids)]
        if (random() < 0.3) hole.flagsticks = [pick(ids)]
      }
      const net = Object.values(scoreRound(round).netCents)
      expect(net.every(Number.isInteger)).toBe(true)
      expect(net.reduce((a, b) => a + b, 0)).toBe(0)
    }
  })
})

describe('scorecard review', () => {
  const cell = (hole: number, value: number | null, confidence = 'high') => ({
    hole,
    value,
    confidence,
  })

  it('matches names to players, closest first', () => {
    const { players } = makeRound()
    expect(matchPlayers(['Vic', 'R', 'sam', 'Zed'], players)).toEqual(['V', 'R', 'S', null])
  })

  it('blanks impossible numbers and flags them', () => {
    const card = parseScannedCard({
      pars: [cell(1, 9), cell(40, 4)],
      players: [{ name: 'V', strokes: [cell(1, 44)], wolfPoints: [], skinHoles: [1, 99] }],
    })
    expect(card.pars).toEqual([{ hole: 1, value: null, confidence: 'low' }])
    expect(card.players[0].strokes[0]).toEqual({ hole: 1, value: null, confidence: 'low' })
    expect(card.players[0].skinHoles).toEqual([1])
  })

  it('refuses an answer in the wrong shape', () => {
    expect(() => parseScannedCard({})).toThrow(/no players/)
    expect(() => parseScannedCard({ pars: [{ hole: 'x' }], players: [] })).toThrow(
      /unexpected shape/,
    )
  })

  it('goes into the round only for matched rows, and becomes money', () => {
    const card = parseScannedCard({
      pars: [cell(1, 5)],
      players: [
        { name: 'V', strokes: [cell(1, 3), cell(12, 4)], wolfPoints: [cell(1, 4)], skinHoles: [1] },
        { name: '?', strokes: [cell(1, 9)], wolfPoints: [], skinHoles: [] },
      ],
    })
    const before = makeRound(9)
    const after = applyScan(before, card, ['V', null])
    expect(after.holes).toHaveLength(18)
    expect(after.holes[0]).toMatchObject({
      par: 5,
      strokes: { V: 3 },
      wolfPoints: { V: 4 },
      skinId: 'V',
    })
    expect(before.holes[0].strokes).toEqual({})
    expect(scoreRound(after)).toMatchObject({ wolfPoints: { V: 4 }, skins: { V: 1 } })
  })
})
