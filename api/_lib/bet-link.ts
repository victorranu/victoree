import { parseBetLink, type Bet, type Hedge } from '../../shared/odds.js'

const PATH = /^\/odds\/bet\/([^/]+)\/([^/]+)(?:\/hedge\/([^/]+)\/([^/]+))?\/?$/

/** Reads the bet, and its hedge if there is one, from a shared address or from the query. */
export function betFromRequest(request: Request): { bet: Bet; hedge: Hedge | null } | null {
  const { pathname, searchParams } = new URL(request.url)
  const path = PATH.exec(pathname)
  const part = (index: number, name: string) => path?.[index] ?? searchParams.get(name) ?? ''
  const bet = parseBetLink(part(1, 'odds'), part(2, 'stake'))
  if (!bet) return null
  const other = parseBetLink(part(3, 'otherOdds'), part(4, 'otherStake'))
  return { bet, hedge: other && { bet, other } }
}
