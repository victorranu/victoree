import { formatCents } from '../../shared/money.js'
import { formatOdds, hedgeResult, payout, type Bet, type Hedge } from '../../shared/odds.js'
import { Canvas, PICTURE, type Color } from './picture.js'

/** The pictures chat apps show for a shared bet and a shared hedge. */

const PAPER: Color = [255, 255, 255]
const INK: Color = [17, 17, 20]
const MUTED: Color = [98, 98, 107]
const LINE: Color = [228, 228, 233]
// --odds, --good and --bad in src/design/index.css
const ACCENT: Color = [138, 82, 0]
const GOOD: Color = [20, 115, 63]
const BAD: Color = [179, 38, 30]

const MARGIN = 80
const GAP = 40

type Item = readonly [label: string, value: string, color: Color]

function start(): Canvas {
  const canvas = new Canvas()
  canvas.rect(0, 0, PICTURE.width, PICTURE.height, PAPER)
  canvas.rect(0, 0, PICTURE.width, 14, ACCENT)
  return canvas
}

function drawRow(canvas: Canvas, items: readonly Item[], top: number, size: number): void {
  const width = (PICTURE.width - MARGIN * 2 - GAP * (items.length - 1)) / items.length
  items.forEach(([label, value, color], index) => {
    const x = MARGIN + index * (width + GAP)
    canvas.text(label, x, top, 40, width, MUTED)
    canvas.text(value, x, top + size + 4, size, width, color)
  })
}

export function drawBet(bet: Bet): Buffer {
  const { american, percent } = formatOdds(bet.odds)
  const { profitCents, totalCents } = payout(bet.odds, bet.stakeCents)
  const canvas = start()
  const odds: Item[] = [
    ['US odds', american, ACCENT],
    ['Chance', `${percent}%`, INK],
  ]
  const money: Item[] = [
    ['You risk', formatCents(bet.stakeCents), INK],
    ['You win', formatCents(profitCents), INK],
    ['Total payout', formatCents(totalCents), INK],
  ]
  drawRow(canvas, odds, 112, 180)
  canvas.rect(MARGIN, 366, PICTURE.width - MARGIN * 2, 3, LINE)
  drawRow(canvas, money, 448, 84)
  return canvas.toPng()
}

export function drawHedge(hedge: Hedge): Buffer {
  const { hitCents, missCents } = hedgeResult(hedge)
  const color = (cents: number) => (cents > 0 ? GOOD : cents < 0 ? BAD : INK)
  const signed = (cents: number) => formatCents(cents, { signed: true })
  const describe = ({ odds, stakeCents }: Bet) =>
    `${formatCents(stakeCents)} at ${formatOdds(odds).american}`
  const canvas = start()
  const results: Item[] = [
    ['If the bet hits', signed(hitCents), color(hitCents)],
    ['If it misses', signed(missCents), color(missCents)],
  ]
  const bets: Item[] = [
    ['The bet', describe(hedge.bet), INK],
    ['The hedge', describe(hedge.other), INK],
  ]
  drawRow(canvas, results, 112, 160)
  canvas.rect(MARGIN, 366, PICTURE.width - MARGIN * 2, 3, LINE)
  drawRow(canvas, bets, 448, 72)
  return canvas.toPng()
}
