// Ported from world-circuit @ 9363033, src/feed/order.ts (DEC-011).
import type { GameDefinition } from '../games/types'

const SEED_KEY = 'vr-feed-seed'

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** One shuffle per browser session, so the order holds still while someone plays. */
export function getOrCreateSeed(): number {
  try {
    const stored = Number(sessionStorage.getItem(SEED_KEY) ?? NaN)
    if (Number.isInteger(stored)) return stored
    const seed = Math.floor(Math.random() * 1_000_000)
    sessionStorage.setItem(SEED_KEY, String(seed))
    return seed
  } catch {
    return 1
  }
}

export function orderFeed(
  games: readonly GameDefinition[],
  seed: number,
  pinnedId?: string,
): GameDefinition[] {
  const result = [...games]
  const random = mulberry32(seed)
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  const pinned = result.find((game) => game.id === pinnedId)
  return pinned ? [pinned, ...result.filter((game) => game !== pinned)] : result
}
