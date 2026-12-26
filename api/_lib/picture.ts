import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { FONT, GLYPHS, PIXELS } from './picture-font.js'

/**
 * Draws the pictures chat apps show for a shared link. They do not accept SVG, so this makes a PNG
 * with letters prepared ahead of time (DEC-025, DEC-040).
 */

export const PICTURE = { width: 1200, height: 630 } as const

export type Color = readonly [number, number, number]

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
  if (!glyph) throw new Error(`No drawing for "${char}". Add it to scripts/make-picture-font.mjs.`)
  return glyph
}

/** What this can draw of any text: accents are dropped, and so is anything else it has no letter for. */
export function drawable(text: string): string {
  return [...text.normalize('NFD').replaceAll('‘', '’').replace(/[“”]/g, '"')]
    .filter((char) => glyphs.has(char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

const fullWidth = (text: string) => [...text].reduce((sum, char) => sum + glyphOf(char).advance, 0)
export const textWidth = (text: string, size: number) => (fullWidth(text) * size) / FONT.size

export class Canvas {
  readonly data: Buffer

  /** Starts white, or from a finished picture of the same size. */
  constructor(base?: Buffer) {
    this.data = base ?? Buffer.alloc(PICTURE.width * PICTURE.height * 3, 255)
  }

  toPng(): Buffer {
    return toPng(this.data)
  }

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
    const scale = Math.min(size / FONT.size, maxWidth / fullWidth(text))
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

/**
 * Reads a PNG made by scripts/make-share-pictures.mjs. Only what Chrome writes is supported: 8 bits
 * per color, not interlaced.
 * @throws when it is anything else, or the wrong size
 */
export function fromPng(png: Buffer): Buffer {
  const { width, height } = PICTURE
  const body: Buffer[] = []
  let channels = 0
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const type = png.toString('ascii', at + 4, at + 8)
    const content = png.subarray(at + 8, at + 8 + png.readUInt32BE(at))
    if (type === 'IHDR') {
      const isRightSize = content.readUInt32BE(0) === width && content.readUInt32BE(4) === height
      channels = { 2: 3, 6: 4 }[content[9]] ?? 0
      if (!isRightSize || content[8] !== 8 || channels === 0 || content[12] !== 0)
        throw new Error('This picture is not a 1200 by 630 color PNG')
    }
    if (type === 'IDAT') body.push(content)
  }
  const rows = inflateSync(Buffer.concat(body))
  const stride = width * channels
  const rgb = Buffer.alloc(width * height * 3)
  let above = Buffer.alloc(stride)
  for (let y = 0; y < height; y += 1) {
    const start = y * (stride + 1)
    const row = rows.subarray(start + 1, start + 1 + stride)
    unfilter(rows[start], row, above, channels)
    for (let x = 0; x < width; x += 1)
      row.copy(rgb, (y * width + x) * 3, x * channels, x * channels + 3)
    above = row
  }
  return rgb
}

/** Undoes a PNG row filter in place (PNG specification, section 9). */
function unfilter(kind: number, row: Buffer, above: Buffer, channels: number): void {
  if (kind > 4) throw new Error(`Unknown PNG filter ${kind}`)
  for (let i = 0; i < row.length; i += 1) {
    const left = i < channels ? 0 : row[i - channels]
    const up = above[i]
    const corner = i < channels ? 0 : above[i - channels]
    const guess = [0, left, up, (left + up) >> 1, kind === 4 ? paeth(left, up, corner) : 0][kind]
    row[i] = (row[i] + guess) & 255
  }
}

function paeth(left: number, up: number, corner: number): number {
  const toLeft = Math.abs(up - corner)
  const toUp = Math.abs(left - corner)
  const toCorner = Math.abs(left + up - 2 * corner)
  if (toLeft <= toUp && toLeft <= toCorner) return left
  return toUp <= toCorner ? up : corner
}
