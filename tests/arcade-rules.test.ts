import { describe, expect, it } from 'vitest'
import { CORE_SCORE_RULES, rankValues, rejectReason } from '../shared/arcade.js'
import { codeProblems, formatForgeScore, parseForgeSpec } from '../shared/forge.js'
import { lowestFreeName, pickNeighborhood } from '../shared/monikers.js'
import { NEIGHBORHOODS, OWNER_NEIGHBORHOOD } from '../shared/neighborhoods.js'
import { GAMES } from '../src/apps/arcade/games/registry'

describe('score rules', () => {
  it('cover every game in the registry, with the same directions', () => {
    expect(Object.keys(CORE_SCORE_RULES).sort()).toEqual(GAMES.map((g) => g.id).sort())
    for (const game of GAMES) {
      expect(CORE_SCORE_RULES[game.id].direction).toBe(game.scoring.primary.direction)
      expect(CORE_SCORE_RULES[game.id].tiebreakDirection).toBe(game.scoring.tiebreak?.direction)
    }
  })

  const dodge = CORE_SCORE_RULES['dendrite-dodge']
  it('accept an honest run and reject one that is too fast', () => {
    const result = { score: 41.3, durationMs: 41300 }
    expect(rejectReason(dodge, result, 43_400)).toBeNull()
    expect(rejectReason(dodge, result, 5_000)).toMatch(/faster/)
  })
  it('reject out of range, fractional and incomplete scores', () => {
    expect(rejectReason(dodge, { score: 9999, durationMs: 1 }, 1e8)).toMatch(/outside/)
    expect(rejectReason(dodge, { score: NaN, durationMs: 1 }, 1e8)).toMatch(/outside/)
    expect(
      rejectReason(CORE_SCORE_RULES['lithium-plating'], { score: 1.5, durationMs: 1 }, 1e6),
    ).toMatch(/whole/)
    expect(
      rejectReason(CORE_SCORE_RULES['fast-charger'], { score: 1, durationMs: 1 }, 1e6),
    ).toMatch(/offset/)
  })
  it('rank lower times and smaller offsets higher', () => {
    expect(
      rankValues(CORE_SCORE_RULES['electrolyte-flow'], { score: 12, durationMs: 1 }).value,
    ).toBe(-12)
    expect(
      rankValues(CORE_SCORE_RULES['fast-charger'], { score: 3, tiebreak: 0.4, durationMs: 1 }),
    ).toEqual({ value: 3, tb: -0.4 })
  })
})

describe('Forge code checks', () => {
  const good = 'function createGame(wc) { return { update() { wc.gameOver(1) }, draw() {} } }'
  it('pass a plain game', () => expect(codeProblems(good)).toEqual([]))
  it.each([
    'fetch("/x")',
    'document.cookie',
    'localStorage.a',
    'new WebSocket("")',
    'eval("1")',
    'import("x")',
    'top.location = 1',
  ])('flag %s', (line) => expect(codeProblems(`${good};${line}`)).toHaveLength(1))
  it('flag code that is too big, never ends, or has no game', () => {
    expect(codeProblems(good + ' '.repeat(40_001))).toHaveLength(1)
    expect(codeProblems('let a = 1')).toHaveLength(2)
  })
  it('refuse a plan with missing or unknown parts', () => {
    expect(() => parseForgeSpec({})).toThrow(/verb/)
    expect(() => parseForgeSpec({ verb: 'fly', ending: 'timer', direction: 'asc' })).toThrow(
      /unknown verb/,
    )
  })
  it('format scores', () => {
    expect(formatForgeScore({ scoreUnit: 's' }, 12.345)).toBe('12.3s')
    expect(formatForgeScore({ scoreUnit: 'cells' }, 1200)).toBe('1,200 cells')
  })
})

describe('neighborhood names', () => {
  it('are unique and picked least-used first', () => {
    expect(new Set(NEIGHBORHOODS).size).toBe(NEIGHBORHOODS.length)
    // Tidy names only: a digit at the end would read like "Mission 2", and long ones do not fit.
    expect(NEIGHBORHOODS.filter((name) => !/^[A-Z][A-Za-z.’&\- ]{2,25}$/.test(name))).toEqual([])
    expect(NEIGHBORHOODS).not.toContain('Downtown')
    const used = new Map(NEIGHBORHOODS.map((name) => [name as string, 1]))
    used.delete('Niles')
    expect(pickNeighborhood(used, 0.99)).toBe('Niles')
  })
})

describe('numbered names', () => {
  it('use the lowest number nobody has, even when a lower one was freed', () => {
    expect(lowestFreeName('Niles', new Set())).toBe('Niles')
    expect(lowestFreeName('Niles', new Set(['Niles', 'Niles 2']))).toBe('Niles 3')
    expect(lowestFreeName('Niles', new Set(['Niles', 'Niles 3']))).toBe('Niles 2')
    expect(lowestFreeName('Niles', new Set(['Niles 2']))).toBe('Niles')
  })
})

describe('the owner’s name', () => {
  it('is on every arcade game, and is never given to a visitor', () => {
    expect(new Set(GAMES.map((game) => game.creatorHandle))).toEqual(new Set([OWNER_NEIGHBORHOOD]))
    const others = NEIGHBORHOODS.filter((name) => name !== OWNER_NEIGHBORHOOD)
    expect(others).toHaveLength(NEIGHBORHOODS.length - 1)
    // Every other name is taken twice, so the owner's would be next if it were not held back.
    const used = new Map(others.map((name) => [name, 2]))
    for (const random of [0, 0.25, 0.5, 0.999])
      expect(pickNeighborhood(used, random)).not.toBe(OWNER_NEIGHBORHOOD)
  })
})
