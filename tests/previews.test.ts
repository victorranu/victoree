import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { drawable, fromPng } from '../api/_lib/picture.js'
import { GET as picture } from '../api/arcade/picture.js'
import { POST as startPlay } from '../api/_lib/arcade/plays.js'
import { POST as submit } from '../api/_lib/arcade/scores.js'
import { GET as sharePage } from '../api/arcade/share.js'
import { coreScoreText } from '../shared/arcade.js'
import { PAGE_PREVIEWS, previewFile, withPreview } from '../shared/previews.js'
import { GAMES } from '../src/apps/arcade/games/registry'
import vercelConfig from '../vercel.json' with { type: 'json' }
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const SITE = 'https://example.test'
const INDEX = '<html><head><title>Old</title></head><body><div id="root"></div></body></html>'

/** Stands in for the public site, with the real files from public/. */
function serveSite() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { pathname } = new URL(url)
      if (pathname === '/index.html') return new Response(INDEX)
      const file = `public${pathname}`
      return existsSync(file)
        ? new Response(new Uint8Array(readFileSync(file)))
        : new Response('', { status: 404 })
    }),
  )
}
const page = async (path: string) => (await sharePage(new Request(SITE + path))).text()
const draw = (query: string) => picture(new Request(`${SITE}/api/arcade/picture?${query}`))
afterEach(() => vi.unstubAllGlobals())

async function savedRun(gameId: string, score: number): Promise<number> {
  setClock('2026-12-23T20:00:00Z')
  const { token } = await newDevice()
  const { body: ticket } = await call(startPlay, '/api/arcade/plays', { token, body: { gameId } })
  advanceClock(score * 1000 + 5000)
  const result = { score, durationMs: 1000, clicks: 1 }
  const saved = await call(submit, '/api/arcade/scores', { token, body: { ...ticket, result } })
  expect(saved.body.playId).toBe(ticket.playId)
  return ticket.playId
}
async function madeGame(title: string): Promise<string> {
  const publicId = 'made-game-1'
  const spec = { title, instructions: 'x', scoreUnit: 'points', direction: 'desc' }
  await getDb().execute({
    sql: `INSERT OR REPLACE INTO forge_games (public_id, prompt, spec, code, status, created_at)
          VALUES (?, 'x', ?, 'x', 'ready', 1)`,
    args: [publicId, JSON.stringify(spec)],
  })
  return publicId
}

describe('pages with a fixed preview', () => {
  it('has a finished picture for every one, small enough for WhatsApp', () => {
    for (const { picture: path } of PAGE_PREVIEWS) {
      const png = readFileSync(`public${path}`)
      expect(png.length, path).toBeLessThan(300_000)
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], path).toEqual([1200, 630])
    }
  })

  it('covers every game, by the same name and with the same score wording', () => {
    for (const { id, title, scoring } of GAMES) {
      const preview = PAGE_PREVIEWS.find(({ path }) => path === `/arcade/g/${id}`)
      expect(preview?.title).toBe(title)
      expect(existsSync(`public/share/${id}-score.png`)).toBe(true)
      for (const score of [1, 12])
        expect(coreScoreText(id, score)).toContain(scoring.primary.format(score))
    }
  })

  it('is reached from every address', () => {
    for (const { path } of PAGE_PREVIEWS.filter((preview) => preview.path !== '/')) {
      const rule = vercelConfig.rewrites.find(({ source }) =>
        new RegExp(`^${source.replace(/:\w+(\([^)]+\))?/g, (_, words) => words ?? '[^/]+')}$`).test(
          path,
        ),
      )
      const file = rule?.destination.replace(/:\w+/, path.split('/').at(-1)!)
      expect(file, path).toBe(`/${previewFile(path)}`)
    }
  })

  it('escapes words that could be HTML', () => {
    const evil = { title: '"><script>x</script>', text: "it's", path: '/', picture: '/p.png' }
    const html = withPreview(INDEX, evil, SITE)
    expect(html).not.toContain('<script>')
    expect(html).toContain('&quot;&gt;&lt;script&gt;')
    expect(html.match(/<title>/g)).toHaveLength(1)
  })
})

describe('a shared score', () => {
  it('shows the score the server saved, in the tags and as a picture', async () => {
    serveSite()
    const playId = await savedRun('heat-sink', 22.8)
    for (const path of [
      `/arcade/g/heat-sink/score/${playId}`,
      `/api/arcade/share?game=heat-sink&play=${playId}`,
    ]) {
      const html = await page(path)
      expect(html).toContain('<title>22.8s in Heat Sink. Beat that.</title>')
      expect(html).toContain(`/api/arcade/picture?game=heat-sink&amp;play=${playId}`)
    }
    const response = await draw(`game=heat-sink&play=${playId}`)
    const png = Buffer.from(await response.arrayBuffer())
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(png.length).toBeLessThan(300_000)
    const background = fromPng(readFileSync('public/share/heat-sink-score.png'))
    expect(fromPng(png).equals(background)).toBe(false)
  })

  it('never shows a score from another game, or one that was not saved', async () => {
    serveSite()
    const playId = await savedRun('heat-sink', 9)
    for (const query of [`game=dendrite-dodge&play=${playId}`, 'game=heat-sink&play=999999']) {
      expect(await page(`/api/arcade/share?${query}`)).toBe(INDEX)
      expect((await draw(query)).status).toBe(404)
    }
  })
})

describe('a made game', () => {
  it('shows its name, and its score when there is one', async () => {
    serveSite()
    const id = await madeGame('Tom & "Jerry" 🍋 Café')
    const html = await page(`/arcade/forge/${id}`)
    expect(html).toContain('<title>Tom &amp; &quot;Jerry&quot; 🍋 Café</title>')
    expect(html).toContain(`/api/arcade/picture?made=${id}"`)
    expect((await draw(`made=${id}`)).headers.get('content-type')).toBe('image/png')
    const playId = await savedRun(`forge:${id}`, 40)
    expect(await page(`/arcade/forge/${id}/score/${playId}`)).toContain('<title>40 points in Tom')
    expect((await draw(`made=${id}&play=${playId}`)).status).toBe(200)
  })

  it('opens the normal page for a game that is gone', async () => {
    serveSite()
    expect(await page('/arcade/forge/never-made')).toBe(INDEX)
    expect((await draw('made=never-made')).status).toBe(404)
  })

  it('draws only letters it has', () => {
    expect(drawable('Café 🍋 “Zoom”')).toBe('Cafe "Zoom"')
    expect(drawable('电池')).toBe('')
  })
})
