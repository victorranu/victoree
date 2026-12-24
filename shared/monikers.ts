import { NEIGHBORHOODS } from './neighborhoods.js'

/**
 * Picks the least-used neighborhood, at random among ties.
 * @param usedCounts how many devices already have each base name
 * @param random a number in [0, 1), passed in so this stays testable
 */
export function pickNeighborhood(usedCounts: ReadonlyMap<string, number>, random: number): string {
  const countOf = (name: string) => usedCounts.get(name) ?? 0
  const fewest = Math.min(...NEIGHBORHOODS.map(countOf))
  const candidates = NEIGHBORHOODS.filter((name) => countOf(name) === fewest)
  return candidates[Math.floor(random * candidates.length)]
}

/** "Mission" for the first device, then "Mission 2", "Mission 3". */
export function monikerFor(base: string, position: number): string {
  return position <= 1 ? base : `${base} ${position}`
}
