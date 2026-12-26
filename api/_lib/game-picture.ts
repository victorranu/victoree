import { Canvas, drawable, PICTURE, textWidth, type Color } from './picture.js'

/** Pictures for a score and for a made game. The background comes from public/share. */

const WHITE: Color = [255, 255, 255]
const MUTED: Color = [154, 161, 176] // --wc-muted in src/design/index.css
const LEFT = 72
/** The background keeps this much of the left side empty for words. */
const WIDTH = 500
const NAME_SIZE = 84
const NAME_LINE = 88
const MAX_LINES = 3

/** Fills lines word by word. Whatever is left goes on the last one, which shrinks to fit. */
function wrap(text: string): string[] {
  const lines: string[] = ['']
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim()
    const isFull = lines.at(-1) !== '' && textWidth(longer, NAME_SIZE) > WIDTH
    if (isFull && lines.length < MAX_LINES) lines.push(word)
    else lines[lines.length - 1] = longer
  }
  return lines
}

export function drawScore(background: Buffer, title: string, score: string): Buffer {
  const canvas = new Canvas(background)
  canvas.text(drawable(title) || 'A new game', LEFT, 150, 46, WIDTH, MUTED)
  canvas.text(drawable(score) || '0', LEFT, 350, 190, WIDTH, WHITE)
  canvas.text('Beat that.', LEFT, PICTURE.height - 96, 72, WIDTH, WHITE)
  return canvas.toPng()
}

export function drawMadeGame(background: Buffer, title: string, creator: string): Buffer {
  const canvas = new Canvas(background)
  const lines = wrap(drawable(title) || 'A new game')
  const top = 330 - ((lines.length - 1) * NAME_LINE) / 2
  canvas.text('Someone made a game', LEFT, 124, 40, WIDTH, MUTED)
  lines.forEach((line, index) =>
    canvas.text(line, LEFT, top + index * NAME_LINE, NAME_SIZE, WIDTH, WHITE),
  )
  canvas.text(`By ${drawable(creator) || 'a visitor'}`, LEFT, PICTURE.height - 84, 40, WIDTH, MUTED)
  return canvas.toPng()
}
