import { formatCents } from '../../shared/money.js'
import { betPath, formatOdds, payout, type Bet } from '../../shared/odds.js'
import { betFromRequest } from '../_lib/bet-link.js'
import { PICTURE } from '../_lib/bet-picture.js'
import { HttpError, route } from '../_lib/http.js'

const PAGE_TIMEOUT_MS = 5000
const OLD_TAGS = /\s*<title>[^<]*<\/title>|\s*<meta\s+(?:name="description"|property="og:)[^>]*>/g

/**
 * Preview tags for one bet. Every value is built from checked numbers, never from the address as
 * typed, so nothing here can carry someone else's HTML.
 */
function previewTags(bet: Bet, origin: string): string {
  const { american, percent } = formatOdds(bet.odds)
  const { profitCents, totalCents } = payout(bet.odds, bet.stakeCents)
  const title = `${american} (${percent}% chance)`
  const text = `Risk ${formatCents(bet.stakeCents)} to win ${formatCents(profitCents)}. Total payout ${formatCents(totalCents)}.`
  const [, , , odds, stake] = betPath(bet).split('/')
  const picture = `${origin}/api/odds/picture?odds=${odds}&amp;stake=${stake}`
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${text}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Sweet Victoree" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${text}" />`,
    `<meta property="og:url" content="${origin}${betPath(bet)}" />`,
    `<meta property="og:image" content="${picture}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="${PICTURE.width}" />`,
    `<meta property="og:image:height" content="${PICTURE.height}" />`,
    `<meta property="og:image:alt" content="${title}. ${text}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ')
}

/**
 * GET /odds/bet/<odds>/<stake>: the normal page, with this bet's preview tags in it. Chat apps read
 * the tags without running any code, so they have to be there before the page loads.
 */
export const GET = route(async (request) => {
  const { host, protocol } = new URL(request.url)
  // Chat apps skip pictures that are not on https, whatever the function was told.
  const origin = `${process.env.VERCEL ? 'https:' : protocol}//${host}`
  const response = await fetch(`${origin}/index.html`, {
    signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
  })
  const page = await response.text()
  // A protected preview site answers with its own sign-in page here.
  if (!response.ok || !page.includes('id="root"'))
    throw new HttpError(502, 'no_page', 'The page could not be loaded. Please try again.')

  const bet = betFromRequest(request)
  const html = bet
    ? page
        .replace(OLD_TAGS, '')
        .replace('</head>', () => `  ${previewTags(bet, origin)}\n  </head>`)
    : page
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
  })
})
