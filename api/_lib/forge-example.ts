import type { ForgeSpec } from '../../shared/forge.js'

/**
 * A hand-written Forge game. It is the example the model learns from, and it is always playable, so
 * Forge has something to show before anyone adds an AI key.
 */
export const EXAMPLE_PUBLIC_ID = 'heat-sink'

export const EXAMPLE_SPEC: ForgeSpec = {
  title: 'Heat Sink',
  instructions: 'Tap the hottest cell to cool it. One cell hits 100° and it is over.',
  verb: 'tap',
  ending: 'failure',
  scoreLabel: 'Survived',
  scoreUnit: 's',
  direction: 'desc',
  design:
    'A 3 by 3 battery pack. Every cell warms up at its own speed and the pack warms faster over time. Tapping a cell vents its heat.',
}

export const EXAMPLE_CODE = `function createGame(wc) {
  const GRID = 3, PAD = 60, GAP = 16
  const SIZE = (wc.size - PAD * 2 - GAP * (GRID - 1)) / GRID
  const START_RATE = 9, RATE_GROWTH = 0.75, COOL_TO = 8
  const cells = []
  for (let i = 0; i < GRID * GRID; i++) {
    cells.push({
      x: PAD + (i % GRID) * (SIZE + GAP),
      y: PAD + Math.floor(i / GRID) * (SIZE + GAP),
      heat: 10 + wc.random() * 25,
      speed: 0.7 + wc.random() * 0.6,
      flash: 0,
    })
  }
  let time = 0, isStarted = false

  function color(heat) {
    const t = Math.min(1, heat / 100)
    return 'hsl(' + (210 - 210 * t) + ', 80%, ' + (38 + 14 * t) + '%)'
  }

  return {
    update(dt) {
      if (!isStarted) return
      time += dt
      const rate = START_RATE + time * RATE_GROWTH
      for (const cell of cells) {
        cell.heat += rate * cell.speed * dt
        cell.flash = Math.max(0, cell.flash - dt * 4)
        if (cell.heat >= 100) {
          cell.heat = 100
          wc.gameOver(Math.round(time * 10) / 10)
          return
        }
      }
    },
    draw(ctx) {
      ctx.fillStyle = '#0f1117'
      ctx.fillRect(0, 0, wc.size, wc.size)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const cell of cells) {
        ctx.fillStyle = color(cell.heat)
        ctx.beginPath()
        ctx.roundRect(cell.x, cell.y, SIZE, SIZE, 18)
        ctx.fill()
        if (cell.flash > 0) {
          ctx.fillStyle = 'rgba(255,255,255,' + cell.flash * 0.6 + ')'
          ctx.fill()
        }
        ctx.fillStyle = '#ffffff'
        ctx.font = '700 34px system-ui, sans-serif'
        ctx.fillText(Math.floor(cell.heat) + '°', cell.x + SIZE / 2, cell.y + SIZE / 2)
      }
      ctx.font = '700 24px system-ui, sans-serif'
      ctx.fillStyle = '#e2e4ea'
      ctx.fillText(isStarted ? time.toFixed(1) + 's' : 'Tap a cell to begin', wc.size / 2, 30)
    },
    down(x, y) {
      const hit = cells.find((c) => x >= c.x && x <= c.x + SIZE && y >= c.y && y <= c.y + SIZE)
      if (!hit) return
      isStarted = true
      hit.heat = COOL_TO
      hit.flash = 1
    },
  }
}
`
