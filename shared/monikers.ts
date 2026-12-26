import { NEIGHBORHOODS, OWNER_NEIGHBORHOOD } from './neighborhoods.js'

/**
 * Picks the least-used neighborhood, at random among ties.
 * @param usedCounts how many devices already have each base name
 * @param random a number in [0, 1), passed in so this stays testable
 */
export function pickNeighborhood(usedCounts: ReadonlyMap<string, number>, random: number): string {
  const countOf = (name: string) => usedCounts.get(name) ?? 0
  const free = NEIGHBORHOODS.filter((name) => name !== OWNER_NEIGHBORHOOD)
  const fewest = Math.min(...free.map(countOf))
  const candidates = free.filter((name) => countOf(name) === fewest)
  return candidates[Math.floor(random * candidates.length)]
}

/** "Mission", or "Mission 2", "Mission 3" and so on: the lowest number nobody has right now. */
export function lowestFreeName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base
  let position = 2
  while (taken.has(`${base} ${position}`)) position += 1
  return `${base} ${position}`
}
