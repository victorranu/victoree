import { formatCents } from '../../shared/money'
import type { Payment } from '../../shared/settle'
import type { PersonNet } from './Settlement'

/**
 * The results as a picture, drawn on this device. It has people's names in it, so it is never
 * uploaded and never put in a link (DEC-040).
 */

const WIDTH = 1080
const MARGIN = 72
const PAY_ROW = 148
const NET_ROW = 92
const INK = '#111114'
const MUTED = '#62626b'
const LINE = '#e4e4e9'
const SOFT = '#f5f5f7'
const GOOD = '#14733f'
const BAD = '#b3261e'
const FONT = "-apple-system, 'SF Pro Text', 'Segoe UI', Roboto, system-ui, sans-serif"

export function drawResults(
  title: string,
  accent: string,
  people: readonly PersonNet[],
  payments: readonly Payment[],
): Promise<File> {
  const nameOf = new Map(people.map((person) => [person.id, person.name]))
  const ranked = [...people].sort((a, b) => b.cents - a.cents)
  const payTop = 240
  const netTop = payTop + Math.max(1, payments.length) * PAY_ROW + 40
  const height = netTop + ranked.length * NET_ROW + 130

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return Promise.reject(new Error('This browser cannot draw pictures'))

  /** Draws text no wider than maxWidth, ending in "…" when it has to be cut. Returns its width. */
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    { weight = 700, maxWidth = WIDTH, isRight = false } = {},
  ): number => {
    context.font = `${weight} ${size}px ${FONT}`
    context.fillStyle = color
    let shown = text
    while (context.measureText(shown).width > maxWidth && shown.length > 1)
      shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`
    const { width } = context.measureText(shown)
    context.fillText(shown, isRight ? x - width : x, y)
    return width
  }

  const right = WIDTH - MARGIN
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, WIDTH, height)
  context.fillStyle = accent
  context.fillRect(0, 0, WIDTH, 16)
  write(title, MARGIN, 164, 84, INK)

  if (payments.length === 0) write('All square.', MARGIN, payTop + 88, 72, accent)
  payments.forEach((payment, index) => {
    const top = payTop + index * PAY_ROW
    context.fillStyle = SOFT
    context.beginPath()
    context.roundRect(MARGIN - 24, top, WIDTH - (MARGIN - 24) * 2, PAY_ROW - 20, 32)
    context.fill()
    const y = top + 82
    const amount = write(formatCents(payment.cents), right, y, 56, INK, { isRight: true })
    // Two names and " pays " share what the amount leaves.
    const nameWidth = (right - MARGIN - amount - 40 - 120) / 2
    let x = MARGIN
    x += write(nameOf.get(payment.fromId) ?? '', x, y, 46, INK, { maxWidth: nameWidth }) + 14
    x += write('pays', x, y, 46, MUTED, { weight: 400 }) + 14
    write(nameOf.get(payment.toId) ?? '', x, y, 46, INK, { maxWidth: nameWidth })
  })

  ranked.forEach((person, index) => {
    const top = netTop + index * NET_ROW
    const color = person.cents > 0 ? GOOD : person.cents < 0 ? BAD : MUTED
    const net = formatCents(person.cents, { signed: true })
    const amount = write(net, right, top + 60, 42, color, { weight: 600, isRight: true })
    const maxWidth = right - MARGIN - amount - 40
    write(person.name, MARGIN, top + 60, 42, INK, { weight: 600, maxWidth })
    context.fillStyle = LINE
    context.fillRect(MARGIN, top + NET_ROW - 2, right - MARGIN, 2)
  })
  write('sweetvictoree.com', MARGIN, height - 48, 32, MUTED, { weight: 500 })

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], 'results.png', { type: 'image/png' }))
          : reject(new Error('The picture could not be made')),
      'image/png',
    ),
  )
}
