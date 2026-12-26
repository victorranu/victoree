// Plays each game for a few seconds, then draws every picture in public/share. Run it after changing
// scripts/share-art.mjs or adding a game: `node scripts/make-share-pictures.mjs`. Needs macOS for the
// letters (Mukta Mahee) and Chrome. It uses its own database.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CORE_SCORE_RULES } from '../shared/arcade.ts'
import { PAGE_PREVIEWS } from '../shared/previews.ts'
import { designs } from './share-art.mjs'
import { DESKTOP, launchChrome, sleep } from './showcase/browser.mjs'
import { startSite } from './showcase/site.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const WORK = resolve(ROOT, '.scratch/share')
const OUT = resolve(ROOT, 'public/share')
const PORT = 4175

/** How each game looks in its picture, and what to do until it looks like a game in progress. */
const GAMES = {
  'dendrite-dodge': {
    color: '#e74c3c',
    titleSize: 62,
    zoom: '150%',
    async play(device, at) {
      await device.press(await at(0.5, 0.5))
      await sleep(750)
    },
  },
  'lithium-plating': {
    color: '#a855f7',
    titleSize: 62,
    position: 'bottom',
    async play(device) {
      const moves = [-3, 2, 0, -1, 3, -3, 1, 3]
      for (const move of moves) {
        for (let step = 0; step < Math.abs(move); step += 1) {
          await device.key(move < 0 ? 'ArrowLeft' : 'ArrowRight')
          await sleep(30)
        }
        await device.key(' ', 'Space')
        await sleep(180)
      }
    },
  },
  'fast-charger': {
    color: '#22c55e',
    titleSize: 62,
    async play(device, at) {
      await device.tapAt(await at(0.5, 0.5))
      await sleep(7600)
    },
  },
  'electrolyte-flow': {
    color: '#f59e0b',
    titleSize: 84,
    zoom: '116%',
    async play(device, at) {
      for (const x of [0.17, 0.33, 0.5]) await device.tapAt(await at(x, 0.5))
      await sleep(500)
    },
  },
  'heat-sink': {
    color: '#f97316',
    titleSize: 84,
    async play(device, at) {
      await device.tapAt(await at(0.2, 0.2))
      await sleep(4300)
    },
  },
}

async function capture(chrome, origin, slug) {
  const { play, position = 'center', zoom = 'cover', color, titleSize } = GAMES[slug]
  const { title, text: hook } = PAGE_PREVIEWS.find(({ path }) => path === `/arcade/g/${slug}`)
  const device = await chrome.newDevice(DESKTOP)
  await device.open(`${origin}/arcade/g/${slug}`)
  const canvas = `document.querySelector('section[aria-label="${title}"] canvas')`
  await device.waitFor(`!!${canvas}`)
  await sleep(500)
  const at = (x, y) =>
    device.evaluate(
      `(() => { const box = ${canvas}.getBoundingClientRect(); return { x: box.left + box.width * ${x}, y: box.top + box.height * ${y} } })()`,
    )
  await play(device, at)
  const image = await device.evaluate(`${canvas}.toDataURL('image/png')`)
  return [slug, { title, hook, image, position, zoom, color, titleSize }]
}

const missing = Object.keys(CORE_SCORE_RULES).filter((slug) => !(slug in GAMES))
if (missing.length > 0) throw new Error(`Say how to play these for a picture: ${missing}`)
rmSync(WORK, { recursive: true, force: true }) // this script's own scratch folder
mkdirSync(WORK, { recursive: true })
mkdirSync(OUT, { recursive: true })
const capturesFile = resolve(ROOT, '.scratch/share-captures.json')
const isArtOnly = process.argv.includes('--art-only') && existsSync(capturesFile)
if (!isArtOnly && spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' }).status !== 0)
  throw new Error('The build failed')

const chrome = await launchChrome(`${WORK}/chrome`)
let site = null
try {
  if (!isArtOnly) {
    site = await startSite({ work: WORK, port: PORT })
    const captured = await Promise.all(
      Object.keys(GAMES).map((slug) => capture(chrome, `http://localhost:${PORT}`, slug)),
    )
    writeFileSync(capturesFile, JSON.stringify(Object.fromEntries(captured)))
  }
  const captures = JSON.parse(readFileSync(capturesFile, 'utf8'))
  // Chrome draws at double size, so this makes 1200 by 630.
  const device = await chrome.newDevice({ width: 600, height: 315, isPhone: false })
  for (const [name, html] of Object.entries(designs(captures))) {
    await device.evaluate(
      `document.documentElement.innerHTML = ${JSON.stringify(html)}; Promise.all([document.fonts.ready, new Promise((done) => setTimeout(done, 60))])`,
    )
    const { data } = await device.page('Page.captureScreenshot', { format: 'png' })
    const png = Buffer.from(data, 'base64')
    writeFileSync(resolve(OUT, `${name}.png`), png)
    console.log(`${name}: ${Math.round(png.length / 1024)} KB`)
  }
} finally {
  await chrome.close()
  if (site) process.kill(-site.pid)
}
