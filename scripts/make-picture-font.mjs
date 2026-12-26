// Draws the letters used in share pictures and writes them to api/_lib/picture-font.ts. Only needed
// again to add a letter: `node scripts/make-picture-font.mjs`. Needs macOS and Chrome.
// Mukta Mahee ships with macOS under the SIL Open Font License, which allows this use.
import { rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'
import { DESKTOP, launchChrome } from './showcase/browser.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const PROFILE = resolve(ROOT, '.scratch/font-chrome')
const SIZE = 150
// Every plain letter, number and sign, because made games have names of their own.
const ASCII = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index))
const CHARS = [...ASCII, '−', '’', '…', '·']

const chrome = await launchChrome(PROFILE)
try {
  const page = await chrome.newDevice(DESKTOP)
  const drawn = await page.evaluate(`(async () => {
    const font = 'bold ${SIZE}px "Mukta Mahee"'
    if (!document.fonts.check(font)) throw new Error('Mukta Mahee is not installed')
    const canvas = new OffscreenCanvas(${SIZE * 2}, ${SIZE * 2})
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.font = font
    const measure = (char) => context.measureText(char)
    const all = ${JSON.stringify(CHARS)}.map((char) => [char, measure(char)])
    const ascent = Math.ceil(Math.max(...all.map(([, m]) => m.actualBoundingBoxAscent))) + 1
    const descent = Math.ceil(Math.max(...all.map(([, m]) => m.actualBoundingBoxDescent))) + 1
    const height = ascent + descent
    const capHeight = Math.round(measure('0').actualBoundingBoxAscent)
    const alphas = []
    const glyphs = all.map(([char, m]) => {
      const left = Math.floor(-m.actualBoundingBoxLeft) - 1
      const width = Math.max(1, Math.ceil(m.actualBoundingBoxRight) + 1 - left)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.fillText(char, -left, ascent)
      const { data } = context.getImageData(0, 0, width, height)
      for (let i = 3; i < data.length; i += 4) alphas.push(data[i])
      return [char, left, width, Math.round(m.width * 100) / 100]
    })
    return { ascent, height, capHeight, glyphs, alphas }
  })()`)
  const { alphas, glyphs, ...metrics } = drawn
  const packed = deflateSync(Buffer.from(alphas), { level: 9 }).toString('base64')
  writeFileSync(
    resolve(ROOT, 'api/_lib/picture-font.ts'),
    `// Made by scripts/make-picture-font.mjs. Do not edit by hand.
// Letter shapes from Mukta Mahee Bold, SIL Open Font License 1.1.

export const FONT = ${JSON.stringify({ size: SIZE, ...metrics })}

/** Letter, left offset, width, advance. */
export const GLYPHS: readonly (readonly [string, number, number, number])[] = ${JSON.stringify(glyphs)}

/** Every letter's coverage, one byte per pixel, one after another, compressed. */
export const PIXELS =
  '${packed}'
`,
  )
  console.log(`${glyphs.length} letters, ${Math.round(packed.length / 1024)} KB`)
} finally {
  await chrome.close()
  rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
