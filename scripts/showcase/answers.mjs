// The scripted answers the stand-in for Claude gives while the showcase runs. The site code that
// asks, checks and builds is the real thing. Only the model on the other end is not.

const BUILT_GAME = `function createGame(wc) {
  const START_WIDTH = 260, HEIGHT = 40, FLOOR = 560
  const stack = [{ x: 170, w: START_WIDTH }]
  let moving = { x: 0, w: START_WIDTH, dir: 1 }
  let speed = 220
  return {
    update(dt) {
      moving.x += moving.dir * speed * dt
      if (moving.x < 0) { moving.x = 0; moving.dir = 1 }
      if (moving.x + moving.w > wc.size) { moving.x = wc.size - moving.w; moving.dir = -1 }
    },
    draw(ctx) {
      ctx.fillStyle = '#0f1117'
      ctx.fillRect(0, 0, wc.size, wc.size)
      const rise = Math.max(0, stack.length - 9) * HEIGHT
      const cell = (x, y, w, hue) => {
        ctx.fillStyle = 'hsl(' + hue + ', 75%, 58%)'
        ctx.beginPath()
        ctx.roundRect(x, y, w, HEIGHT - 5, 7)
        ctx.fill()
      }
      stack.forEach((c, i) => cell(c.x, FLOOR - i * HEIGHT + rise, c.w, 215 + i * 9))
      cell(moving.x, FLOOR - stack.length * HEIGHT + rise, moving.w, 45)
      ctx.fillStyle = '#e2e4ea'
      ctx.font = '700 56px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(String(stack.length - 1), wc.size / 2, 84)
    },
    down() {
      const top = stack[stack.length - 1]
      const left = Math.max(top.x, moving.x)
      const right = Math.min(top.x + top.w, moving.x + moving.w)
      if (right - left < 4) return wc.gameOver(stack.length - 1)
      stack.push({ x: left, w: right - left })
      moving = { x: stack.length % 2 ? 0 : wc.size - (right - left), w: right - left, dir: stack.length % 2 ? 1 : -1 }
      speed += 14
    },
  }
}`

const PLAN = {
  title: 'Cell Stacker',
  instructions: 'Tap to drop each battery cell on the one below.',
  verb: 'tap',
  ending: 'failure',
  scoreLabel: 'Stacked',
  scoreUnit: 'cells',
  direction: 'desc',
  design: 'A cell slides side to side. Tap to drop it. Whatever hangs over is cut off.',
}

const HOLES = Array.from({ length: 9 }, (_, index) => index + 1)
export const CARD = {
  pars: [4, 5, 3, 4, 4, 3, 5, 4, 4],
  players: [
    { name: 'Ann', strokes: [4, 6, 3, 5, 4, 3, 6, 4, 5] },
    { name: 'Benny', strokes: [5, 5, 4, 4, 5, 3, 5, 5, 4] },
    { name: 'CAL', strokes: [5, 7, 3, 5, 4, 4, 6, 4, 6] },
  ],
}
/** Cells the pretend reader is not sure of. The person must be shown both. */
export const UNSURE = [
  { player: 0, hole: 7, reads: 8 },
  { player: 2, hole: 4, reads: null },
]

function readCard() {
  const cells = (values, player) =>
    HOLES.map((hole, index) => {
      const unsure = UNSURE.find((cell) => cell.player === player && cell.hole === hole)
      return unsure
        ? { hole, value: unsure.reads, confidence: 'low' }
        : { hole, value: values[index], confidence: 'high' }
    })
  return {
    pars: cells(CARD.pars, -1),
    players: CARD.players.map(({ name, strokes }, player) => ({
      name,
      strokes: cells(strokes, player),
      wolfPoints: [],
      skinHoles: [],
    })),
  }
}

export function answer(request) {
  const { model } = request
  if (model.includes('haiku'))
    return { text: JSON.stringify({ isAllowed: true, reason: '', plan: PLAN }), delayMs: 300 }
  if (model.includes('sonnet')) return { text: '```js\n' + BUILT_GAME + '\n```', delayMs: 250 }
  return { text: JSON.stringify(readCard()), delayMs: 100 }
}
