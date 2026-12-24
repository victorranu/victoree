import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { formatCents } from '../../shared/money.js'
import { formatOdds, payout, type Bet } from '../../shared/odds.js'
import { FONT, GLYPHS, PIXELS } from './bet-font.js'

/**
 * The picture chat apps show for a shared bet. They do not accept SVG, so this draws a PNG with
 * letters prepared ahead of time (DEC-025).
 */

export const PICTURE = { width: 1200, height: 630 } as const

type Color = readonly [number, number, number]
const PAPER: Color = [255, 255, 255]
const INK: Color = [17, 17, 20]
const MUTED: Color = [98, 98, 107]
const LINE: Color = [228, 228, 233]
const ACCENT: Color = [138, 82, 0] // --odds in src/design/index.css

const MARGIN = 80
const GAP = 40

interface Glyph {
  left: number
  width: number
  advance: number
  start: number
}

const pixels = inflateSync(Buffer.from(PIXELS, 'base64'))
const glyphs = new Map<string, Glyph>()
let nextStart = 0
for (const [char, left, width, advance] of GLYPHS) {
  glyphs.set(char, { left, width, advance, start: nextStart })
  nextStart += width * FONT.height
}

function glyphOf(char: string): Glyph {
  const glyph = glyphs.get(char)
  if (!glyph) throw new Error(`No drawing for "${char}". Add it to scripts/make-bet-font.mjs.`)
  return glyph
}

class Canvas {
  readonly data = Buffer.alloc(PICTURE.width * PICTURE.height * 3, 255)

  rect(x: number, y: number, width: number, height: number, color: Color): void {
    for (let row = y; row < y + height; row += 1)
      for (let column = x; column < x + width; column += 1) this.blend(column, row, color, 1)
  }

  blend(x: number, y: number, color: Color, alpha: number): void {
    if (x < 0 || y < 0 || x >= PICTURE.width || y >= PICTURE.height) return
    const at = (y * PICTURE.width + x) * 3
    for (let part = 0; part < 3; part += 1)
      this.data[at + part] = Math.round(this.data[at + part] * (1 - alpha) + color[part] * alpha)
  }

  /** Draws text with its baseline at y, made smaller when it would be wider than maxWidth. */
  text(text: string, x: number, y: number, size: number, maxWidth: number, color: Color): void {
    const fullWidth = [...text].reduce((sum, char) => sum + glyphOf(char).advance, 0)
    const scale = Math.min(size / FONT.size, maxWidth / fullWidth)
    let pen = x
    for (const char of text) {
      const glyph = glyphOf(char)
      this.glyph(glyph, pen + glyph.left * scale, y - FONT.ascent * scale, scale, color)
      pen += glyph.advance * scale
    }
  }

  /** Each picture pixel takes the average of the letter pixels under it, so edges stay smooth. */
  private glyph(glyph: Glyph, left: number, top: number, scale: number, color: Color): void {
    const right = left + glyph.width * scale
    const bottom = top + FONT.height * scale
    for (let y = Math.floor(top); y < bottom; y += 1) {
      for (let x = Math.floor(left); x < right; x += 1) {
        const alpha = average(glyph, (x - left) / scale, (y - top) / scale, 1 / scale)
        if (alpha > 0) this.blend(x, y, color, alpha)
      }
    }
  }
}

function average(glyph: Glyph, x: number, y: number, side: number): number {
  let sum = 0
  for (let row = Math.max(0, Math.floor(y)); row < Math.min(FONT.height, y + side); row += 1) {
    const tall = Math.min(row + 1, y + side) - Math.max(row, y)
    const rowStart = glyph.start + row * glyph.width
    for (
      let column = Math.max(0, Math.floor(x));
      column < Math.min(glyph.width, x + side);
      column += 1
    ) {
      const wide = Math.min(column + 1, x + side) - Math.max(column, x)
      sum += pixels[rowStart + column] * tall * wide
    }
  }
  return sum / (255 * side * side)
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(body.length)
  const content = Buffer.concat([Buffer.from(type, 'ascii'), body])
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(content))
  return Buffer.concat([head, content, check])
}

function toPng(rgb: Buffer): Buffer {
  const { width, height } = PICTURE
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2], 8) // 8 bits per color, red green blue
  const rows = Buffer.alloc((width * 3 + 1) * height) // each row starts with a 0: no filter
  for (let y = 0; y < height; y += 1)
    rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export function drawBet(bet: Bet): Buffer {
  const { american, percent } = formatOdds(bet.odds)
  const { profitCents, totalCents } = payout(bet.odds, bet.stakeCents)
  const canvas = new Canvas()
  canvas.rect(0, 0, PICTURE.width, PICTURE.height, PAPER)
  canvas.rect(0, 0, PICTURE.width, 14, ACCENT)

  const row = (
    items: readonly (readonly [label: string, value: string, color: Color])[],
    top: number,
    size: number,
  ) => {
    const width = (PICTURE.width - MARGIN * 2 - GAP * (items.length - 1)) / items.length
    items.forEach(([label, value, color], index) => {
      const x = MARGIN + index * (width + GAP)
      canvas.text(label, x, top, 40, width, MUTED)
      canvas.text(value, x, top + size + 4, size, width, color)
    })
  }
  row(
    [
      ['US odds', american, ACCENT],
      ['Chance', `${percent}%`, INK],
    ],
    112,
    180,
  )
  canvas.rect(MARGIN, 366, PICTURE.width - MARGIN * 2, 3, LINE)
  row(
    [
      ['You risk', formatCents(bet.stakeCents), INK],
      ['You win', formatCents(profitCents), INK],
      ['Total payout', formatCents(totalCents), INK],
    ],
    448,
    84,
  )
  return toPng(canvas.data)
}
