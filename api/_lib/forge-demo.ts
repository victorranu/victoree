import type { ForgeSpec } from '../../shared/forge.js'

/**
 * A hand-written game that is always listed under "Make a game", so there is something to play there
 * before anyone makes one. It follows the same rules as a game Claude writes.
 */
export const DEMO_PUBLIC_ID = 'lemon-drop'

export const DEMO_SPEC: ForgeSpec = {
  title: 'Lemon Drop',
  instructions: 'Slide the bucket to catch lemons. Miss three and you are out.',
  verb: 'drag',
  ending: 'failure',
  scoreLabel: 'Caught',
  scoreUnit: 'caught',
  direction: 'desc',
  design:
    'Lemons fall from the top, faster and more often as time goes on. The bucket follows your finger. Every catch scores one. Three misses end the run.',
}

export const DEMO_CODE = `function createGame(wc) {
  const BUCKET_W = 120, BUCKET_H = 70, BUCKET_Y = 500, FLOOR = 585, RADIUS = 22
  const START_SPEED = 210, SPEED_GROWTH = 9, START_GAP = 1.05, MIN_GAP = 0.32, GAP_SHRINK = 0.018
  const MAX_MISSES = 3
  let bucketX = wc.size / 2, time = 0, untilNext = 0, caught = 0, misses = 0
  let isStarted = false, squash = 0, flash = 0
  let lemons = [], drops = []

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value))

  function splash(x, y) {
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI * (1 + wc.random())
      const speed = 90 + wc.random() * 170
      drops.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.6 })
    }
  }

  function lemon(ctx, x, y, size, turn) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    ctx.fillStyle = '#ffd93b'
    ctx.beginPath()
    ctx.ellipse(0, 0, size * 1.25, size, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(size * 1.2, 0, size * 0.32, size * 0.24, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.beginPath()
    ctx.ellipse(-size * 0.4, -size * 0.4, size * 0.35, size * 0.18, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#4ade80'
    ctx.beginPath()
    ctx.ellipse(-size * 1.3, -size * 0.25, size * 0.5, size * 0.22, 0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  function steer(x) {
    bucketX = clamp(x, BUCKET_W / 2, wc.size - BUCKET_W / 2)
  }

  return {
    update(dt) {
      if (!isStarted) return
      time += dt
      squash = Math.max(0, squash - dt * 5)
      flash = Math.max(0, flash - dt * 2.5)
      untilNext -= dt
      if (untilNext <= 0) {
        untilNext = Math.max(MIN_GAP, START_GAP - time * GAP_SHRINK)
        lemons.push({
          x: 50 + wc.random() * (wc.size - 100),
          y: -30,
          speed: (START_SPEED + time * SPEED_GROWTH) * (0.85 + wc.random() * 0.3),
          turn: wc.random() * 6,
          spin: (wc.random() - 0.5) * 5,
        })
      }
      for (const item of lemons) {
        const before = item.y
        item.y += item.speed * dt
        item.turn += item.spin * dt
        const isOverBucket = Math.abs(item.x - bucketX) < BUCKET_W / 2 + RADIUS * 0.5
        if (isOverBucket && before < BUCKET_Y + 30 && item.y >= BUCKET_Y) {
          item.isDone = true
          caught += 1
          squash = 1
          splash(item.x, BUCKET_Y)
        } else if (item.y > FLOOR) {
          item.isDone = true
          misses += 1
          flash = 1
          splash(item.x, FLOOR)
        }
      }
      lemons = lemons.filter((item) => !item.isDone)
      for (const drop of drops) {
        drop.x += drop.vx * dt
        drop.y += drop.vy * dt
        drop.vy += 620 * dt
        drop.life -= dt
      }
      drops = drops.filter((drop) => drop.life > 0)
      if (misses >= MAX_MISSES) wc.gameOver(caught)
    },
    draw(ctx) {
      ctx.fillStyle = '#0f1117'
      ctx.fillRect(0, 0, wc.size, wc.size)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = 'rgba(255,255,255,0.09)'
      ctx.font = '800 220px system-ui, sans-serif'
      if (isStarted) ctx.fillText(String(caught), wc.size / 2, 270)

      for (const item of lemons) lemon(ctx, item.x, item.y, RADIUS, item.turn)

      const wide = BUCKET_W * (1 + squash * 0.12)
      const tall = BUCKET_H * (1 - squash * 0.14)
      const top = BUCKET_Y + BUCKET_H - tall
      ctx.fillStyle = '#3b82f6'
      ctx.beginPath()
      ctx.moveTo(bucketX - wide / 2, top)
      ctx.lineTo(bucketX + wide / 2, top)
      ctx.lineTo(bucketX + wide * 0.36, top + tall)
      ctx.lineTo(bucketX - wide * 0.36, top + tall)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#93c5fd'
      ctx.fillRect(bucketX - wide / 2 - 5, top - 6, wide + 10, 12)

      ctx.fillStyle = '#ffe98a'
      for (const drop of drops) {
        ctx.globalAlpha = Math.min(1, drop.life * 2.5)
        ctx.beginPath()
        ctx.arc(drop.x, drop.y, 5, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < MAX_MISSES; i++) {
        ctx.globalAlpha = i < MAX_MISSES - misses ? 1 : 0.2
        lemon(ctx, 42 + i * 52, 40, 14, 0)
      }
      ctx.globalAlpha = 1
      if (flash > 0) {
        ctx.fillStyle = 'rgba(239,68,68,' + flash * 0.25 + ')'
        ctx.fillRect(0, 0, wc.size, wc.size)
      }
      if (!isStarted) {
        lemon(ctx, wc.size / 2, 190, 60, -0.35)
        ctx.fillStyle = '#e2e4ea'
        ctx.font = '700 34px system-ui, sans-serif'
        ctx.fillText('Touch and slide to begin', wc.size / 2, 330)
      }
    },
    down(x) {
      isStarted = true
      steer(x)
    },
    move(x) {
      if (isStarted) steer(x)
    },
  }
}
`
