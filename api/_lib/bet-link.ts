import { parseBetLink, type Bet } from '../../shared/odds.js'

/** Reads the bet from /odds/bet/<odds>/<stake>, or from ?odds= and ?stake=. */
export function betFromRequest(request: Request): Bet | null {
  const { pathname, searchParams } = new URL(request.url)
  const match = /^\/odds\/bet\/([^/]+)\/([^/]+)\/?$/.exec(pathname)
  return parseBetLink(
    match?.[1] ?? searchParams.get('odds') ?? '',
    match?.[2] ?? searchParams.get('stake') ?? '',
  )
}
