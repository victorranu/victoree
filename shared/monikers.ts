/** Bay Area neighborhoods. Every device is named after one (DEC-002). */
export const NEIGHBORHOODS = [
  'Irvington',
  'Mission',
  'Centerville',
  'SoMa',
  'Marina',
  'Niles',
  'Noe Valley',
  'Dogpatch',
  'Rockridge',
  'Temescal',
  'Fruitvale',
  'Willow Glen',
  'Warm Springs',
  'Japantown',
  'Jack London',
  'Hayes Valley',
  'North Beach',
  'Potrero Hill',
  'Bernal Heights',
  'Glen Park',
  'Cole Valley',
  'Inner Sunset',
  'Outer Sunset',
  'Richmond',
  'Presidio',
  'Russian Hill',
  'Nob Hill',
  'Chinatown',
  'Excelsior',
  'Bayview',
  'Castro',
  'Haight',
  'Alamo Square',
  'Twin Peaks',
  'Mission San Jose',
  'Ardenwood',
  'Piedmont',
  'Montclair',
  'Grand Lake',
  'Uptown',
  'Elmwood',
  'Thousand Oaks',
  'West End',
  'Bay Farm',
  'Rose Garden',
  'Naglee Park',
  'Almaden',
  'Evergreen',
  'Berryessa',
  'Alum Rock',
  'Santana Row',
  'Professorville',
  'Old Mountain View',
  'Burlingame Hills',
  'San Mateo Park',
  'Half Moon Bay',
  'Sausalito',
  'Mill Valley',
  'Tiburon',
  'Pacifica',
] as const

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
