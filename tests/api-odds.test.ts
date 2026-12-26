import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET as betPage } from '../api/odds/bet.js'
import { GET as picture } from '../api/odds/picture.js'
import vercelConfig from '../vercel.json' with { type: 'json' }

const SITE = 'https://example.test'
const INDEX = `<!doctype html><html><head><title>Victor Ranu</title>
<meta
      name="description"
      content="Old"
    />
<meta property="og:title" content="Victor Ranu" /></head><body><div id="root"></div></body></html>`

const open = (path: string, page = new Response(INDEX)) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => page),
  )
  return betPage(new Request(SITE + path))
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('shared bet page', () => {
  it.each(['/odds/bet/10-37/1000', '/api/odds/bet?odds=10-37&stake=1000'])(
    '%s carries the bet in its preview tags',
    async (path) => {
      const html = await (await open(path)).text()
      expect(html).toContain('<title>+270 (27.03% chance)</title>')
      expect(html).toContain('content="Risk $10.00 to win $27.00. Total payout $37.00."')
      expect(html).toContain(
        `property="og:image" content="${SITE}/api/odds/picture?odds=10-37&amp;stake=1000"`,
      )
      expect(html.match(/<title>/g)).toHaveLength(1)
      expect(html.match(/og:title/g)).toHaveLength(1)
      expect(html).not.toContain('Old')
      expect(html).toContain('<div id="root">')
    },
  )

  it('carries both bets of a hedge', async () => {
    for (const path of [
      '/odds/bet/1-37/500/hedge/11-21/9690',
      '/api/odds/bet?odds=1-37&stake=500&otherOdds=11-21&otherStake=9690',
    ]) {
      const html = await (await open(path)).text()
      expect(html).toContain('<title>+$83.10 if it hits, +$83.09 if it misses</title>')
      expect(html).toContain('content="Bet $5.00 at +3600, hedged with $96.90 at −110."')
      expect(html).toContain(`content="${SITE}/odds/bet/1-37/500/hedge/11-21/9690"`)
      expect(html).toContain('stake=500&amp;otherOdds=11-21&amp;otherStake=9690"')
    }
  })

  it('leaves the page alone when the bet makes no sense, and never echoes the address', async () => {
    const html = await (await open('/odds/bet/"><script>alert(1)</script>/1000')).text()
    expect(html).toBe(INDEX)
  })

  it('does not pass on a sign-in page or an error', async () => {
    expect((await open('/odds/bet/10-37/1000', new Response('Sign in'))).status).toBe(502)
    const broken = new Response(INDEX, { status: 500 })
    expect((await open('/odds/bet/10-37/1000', broken)).status).toBe(502)
  })

  it('is reached before the rule that sends every address to the front page', () => {
    const at = vercelConfig.rewrites.findIndex((rule) => rule.source === '/odds/bet/:odds/:stake')
    expect(vercelConfig.rewrites[at].destination).toBe('/api/odds/bet?odds=:odds&stake=:stake')
    expect(vercelConfig.rewrites.at(-1)!.destination).toBe('/index.html')
    expect(at).toBeLessThan(vercelConfig.rewrites.length - 1)
  })
})

describe('shared bet picture', () => {
  const draw = (query: string) => picture(new Request(`${SITE}/api/odds/picture?${query}`))

  it.each([
    ['a long shot', 'odds=10-37&stake=1000'],
    ['a favorite', 'odds=999-1000&stake=1'],
    ['big money', 'odds=333-1000&stake=999999999'],
    ['a hedge', 'odds=1-37&stake=500&otherOdds=11-21&otherStake=9690'],
    ['every digit', 'odds=12345-67890&stake=123456789'],
  ])('draws %s as a real PNG, small enough for WhatsApp', async (_, query) => {
    const response = await draw(query)
    const png = Buffer.from(await response.arrayBuffer())
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect(png.length).toBeLessThan(300_000)
    const start = png.indexOf('IDAT')
    const body = png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4))
    expect(inflateSync(body)).toHaveLength((1200 * 3 + 1) * 630)
  })

  it('refuses a bet that makes no sense', async () => {
    expect((await draw('odds=37-10&stake=1000')).status).toBe(404)
    expect((await draw('')).status).toBe(404)
  })
})
