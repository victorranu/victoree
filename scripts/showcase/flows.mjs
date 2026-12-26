// What a person would do on each page, and what must be true afterwards. Every check that fails is
// collected, so one run shows everything that is wrong.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sleep } from './browser.mjs'
import { PAGE_PREVIEWS } from '../../shared/previews.ts'
import { NEIGHBORHOODS } from '../../shared/neighborhoods.ts'

const PREVIEW_PICTURE = resolve(import.meta.dirname, '../../docs/screenshots/bet-preview.png')
const GOLF_RESULTS_PICTURE = resolve(import.meta.dirname, '../../docs/screenshots/golf-results.png')
const LITHIUM_PICTURE = resolve(import.meta.dirname, '../../docs/screenshots/lithium-phone.jpg')

const range = (count) => Array.from({ length: count }, (_, index) => index)

/** Reads the net list on a results page: { Ann: 450, ... } in cents. */
const NETS = `Object.fromEntries([...document.querySelectorAll('[aria-label="Net for each player"] li')].map((row) => {
  const [name, amount] = row.querySelector('span').innerText.split('\\n')
  const cents = Math.round(parseFloat(amount.replace(/[^0-9.]/g, '')) * 100)
  return [name, /^[-\u2212]/.test(amount) ? -cents : cents]
}))`
/** The seven boxes of the bet itself. The hedge below has its own. */
const BET_BOXES = `[...document.querySelectorAll('main input')].slice(0, 7).map((input) => input.value)`
const PAYMENTS = `[...document.querySelectorAll('[aria-label="Payments"] li')].map((row) => row.innerText.replace(/\\s+/g, ' ')).sort()`

export async function odds({ device, origin, check, shoot }) {
  await device.open(`${origin}/odds`)
  const values = () => device.evaluate(BET_BOXES)
  const US = 'US oddsLike +270 or -150'
  check.equal('Odds: 20% converts exactly', await values(), [
    '+400',
    '20',
    '20',
    '5.00',
    '4:1',
    '10',
    '40',
  ])
  await device.seesText('Risk $10.00 to win $40.00 profit, for a $50.00 total payout.')
  await device.type('You win$', '100')
  check.equal('Odds: typing a win of $100 at +400 risks $25', (await values()).slice(5), [
    '25',
    '100',
  ])
  await device.type(US, '-150')
  check.equal('Odds: the win typed stays when the odds change', (await values()).slice(5), [
    '150',
    '100',
  ])
  await device.type('You risk$', '10')
  check.equal('Odds: US −150 is 60%', (await values())[1], '60')
  await device.type(US, '+270')
  check.equal('Odds: US +270 is 27.03%', (await values())[1], '27.03')

  await device.tap('Save bet')
  await device.seesText('$10.00 pays $37.00')
  await device.type(US, '+3600')
  await device.type('You risk$', '5')
  await device.type('US odds on the other side', '-110')
  const outcomes = () =>
    device.evaluate(`[...document.querySelectorAll('main dd')].map((item) => item.innerText)`)
  await device.seesText('You make at least $83.09, whoever wins.')
  check.equal('Hedge: $5 to win $180 locks in the same either way', await outcomes(), [
    '+$83.10',
    '+$83.09',
  ])
  await shoot('odds-hedge', '/odds', { stay: true, scrollTo: 'How to hedge' })
  await device.tap('Cover my bet')
  check.equal('Hedge: covering the bet makes a miss cost nothing', await outcomes(), [
    '+$174.50',
    '$0.00',
  ])
  await device.type('Bet on the other side$', '50')
  check.equal('Hedge: any other amount works too', await outcomes(), ['+$130.00', '+$40.45'])
  await device.open(`${origin}/odds/bet/1-37/500/hedge/11-21/9690`)
  check.equal('Hedge: a shared link opens the same hedge', await outcomes(), ['+$83.10', '+$83.09'])
  await device.type(US, '+270')
  await device.type('You risk$', '10')
  await device.open(`${origin}/odds`)
  check.equal('Odds: a typed bet is still there after a reload', (await values())[0], '+270')
  await device.tap('20%')
  await device.tap('+270 (27.03%)$10.00 pays $37.00')
  check.equal('Odds: a saved bet opens again', (await values()).slice(0, 2), ['+270', '27.03'])
  await shoot('odds', '/odds')
}

/** What a chat app does with a shared bet, then what the friend who taps it sees. */
export async function sharedBet({ device, origin, check, shoot }) {
  const link = `${origin}/odds/bet/10-37/1000`
  const page = await (await fetch(link)).text() // no code runs, just like a chat app
  const tag = (name) => new RegExp(`property="og:${name}" content="([^"]*)"`).exec(page)?.[1]
  check.equal(
    'Shared bet: the preview says the odds and the money',
    [tag('title'), tag('description')],
    ['+270 (27.03% chance)', 'Risk $10.00 to win $27.00. Total payout $37.00.'],
  )
  const picture = await fetch(tag('image').replaceAll('&amp;', '&'))
  const bytes = Buffer.from(await picture.arrayBuffer())
  check.equal(
    'Shared bet: the preview picture is a 1200 by 630 PNG',
    [picture.headers.get('content-type'), bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
    ['image/png', 1200, 630],
  )
  writeFileSync(PREVIEW_PICTURE, bytes)

  await device.open(link)
  const values = () => device.evaluate(BET_BOXES)
  check.equal('Shared bet: the link opens the same bet', await values(), [
    '+270',
    '27.03',
    '27.03',
    '3.70',
    '27:10',
    '10',
    '27',
  ])
  await device.evaluate(
    `navigator.clipboard.writeText = async (text) => { window.__copied = text }`,
  )
  await device.evaluate(`Object.defineProperty(navigator, 'share', { value: undefined })`)
  await device.tap('Share bet')
  check.equal(
    'Shared bet: Share sends only the link',
    await device.waitFor('window.__copied'),
    link,
  )
  await shoot('odds-shared', '/odds/bet/10-37/1000')
  await device.type('US oddsLike +270 or -150', '+300')
  check.equal(
    'Shared bet: changing it leaves the old link and keeps typing in the box',
    await device.evaluate('[location.pathname, document.activeElement.value]'),
    ['/odds', '+300'],
  )
}

/** What a chat app reads from an address: the title and the picture, with no code running. */
async function preview(address) {
  const page = await (await fetch(address)).text()
  const tag = (name) => new RegExp(`property="og:${name}" content="([^"]*)"`).exec(page)?.[1]
  const url = new URL(tag('image').replaceAll('&amp;', '&'))
  const picture = await fetch(new URL(address).origin + url.pathname + url.search)
  const bytes = Buffer.from(await picture.arrayBuffer())
  const isPicture = picture.headers.get('content-type') === 'image/png'
  return { title: tag('title'), size: isPicture ? bytes.readUInt32BE(16) : 0, name: url.pathname }
}

export async function previews({ origin, check }) {
  const wrong = []
  for (const { path, title, picture } of PAGE_PREVIEWS) {
    const seen = await preview(origin + path)
    if (seen.title !== title || seen.size !== 1200 || seen.name !== picture)
      wrong.push({ path, ...seen })
  }
  check.equal(`Previews: all ${PAGE_PREVIEWS.length} pages have their own picture`, wrong, [])
  const demo = await preview(`${origin}/arcade/forge/lemon-drop`)
  check.equal(
    'Previews: a made game has a card with its name',
    [demo.title, demo.size],
    ['Lemon Drop', 1200],
  )
}

/** Taps Share on a phone and reports what was handed to the share sheet. */
async function shareResults(device, picturePath) {
  await device.evaluate(`(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text, files }) => {
      const bytes = new Uint8Array(await files[0].arrayBuffer())
      window.__shared = { text, type: files[0].type, data: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) }
    } })
  })()`)
  await device.tap('Share the results')
  const shared = await device.waitFor('window.__shared')
  writeFileSync(picturePath, Buffer.from(shared.data, 'base64'))
  return shared
}

async function addPlayers(device, names) {
  for (const [index, name] of names.entries()) await device.type(`Player ${index + 1} name`, name)
}
async function turnOn(device, label) {
  const isOff = `document.querySelector('[role=switch][aria-checked=false]') && [...document.querySelectorAll('[role=switch][aria-checked=false]')].some((s) => s.innerText.startsWith(${JSON.stringify(label)}))`
  if (await device.evaluate(`!!(${isOff})`)) {
    await device.tap(label, { isExact: false })
    await device.waitFor(`!(${isOff})`)
  }
}

/**
 * Eighteen holes. On hole h, player h (in rotation) makes the only birdie and is a lone wolf. The
 * expected numbers below were worked out by hand from the rules, not by the engine:
 * Wolf at 5 a win: 25, 25, 20, 20 points, average 22.5. Skins: 5, 5, 4, 4.
 * Snake: three 3-putts at $2, Dee holds it. Flagstick: two at $1, Ben has it.
 */
export async function golfRound({ device, origin, check, shoot }) {
  const names = ['Ann', 'Ben', 'Cal', 'Dee']
  await device.open(`${origin}/golf`)
  await addPlayers(device, names)
  await device.tap('Team win 2, lone 4, blind 6. Change points')
  await device.type('Lone wolf wins', 5)
  for (const game of ['Skins', 'Snake', 'Flagstick']) await turnOn(device, game)
  await device.type('Each 3-putt adds$', 2)
  await device.type('Each flagstick adds$', 1)
  await device.tap('3-putts not logged on a hole, one more')
  await shoot('golf-setup', '/golf', { stay: true })
  await device.tap('Start scoring')
  for (const hole of range(18)) {
    await device.waitFor(`document.querySelector('h2')?.innerText.endsWith('${hole + 1}')`)
    const birdie = hole % 4
    for (const [index, name] of names.entries())
      await device.type(`${name} strokes`, index === birdie ? 3 : 4)
    await device.tap('Lone wolf')
    const pick = (section, name) =>
      device.evaluate(
        `[...document.querySelectorAll('section[aria-label="${section}"] button')].find((b) => b.innerText === '${name}').click()`,
      )
    if (hole === 2) await pick('3-putts', 'Cal')
    if (hole === 9) await pick('3-putts', 'Dee')
    if (hole === 1) await pick('Flagstick', 'Ann')
    if (hole === 6) await pick('Flagstick', 'Ben')
    if (hole === 9) await shoot('golf-hole', '/golf', { stay: true })
    if (hole < 17) await device.tap(`Hole ${hole + 2}`)
  }
  await device.tap('Payout')
  check.equal('Golf: 18 holes, flagstick split', await device.evaluate(NETS), {
    Ann: 600,
    Ben: 800,
    Cal: -300,
    Dee: -1100,
  })
  await device.tap('Setup')
  await device.tap('Everyone pays')
  await device.tap('Payout')
  check.equal('Golf: 18 holes, everyone pays', await device.evaluate(NETS), {
    Ann: 450,
    Ben: 1250,
    Cal: -450,
    Dee: -1250,
  })
  check.equal('Golf: fewest payments', await device.evaluate(PAYMENTS), [
    'Cal pays Ann $4.50',
    'Dee pays Ben $12.50',
  ])
  await shoot('golf-payout', '/golf', { stay: true })
  const shared = await shareResults(device, GOLF_RESULTS_PICTURE)
  check.equal(
    'Golf: sharing sends the results as a picture and as text',
    [shared.type, shared.text.includes('Dee pays Ben $12.50')],
    ['image/png', true],
  )
  await device.open(`${origin}/golf`)
  await device.tap('Payout')
  check.equal('Golf: the round survives a reload', (await device.evaluate(PAYMENTS)).length, 2)
}

export async function poker({ device, origin, check, shoot }) {
  await device.open(`${origin}/poker`)
  const names = ['Ann', 'Ben', 'Cal', 'Dee']
  await device.evaluate(`(() => {
    const names = ${JSON.stringify(names)}
    window.__rename = (index) => { const f = document.querySelectorAll('input[aria-label="Player name"]')[index]; f.focus(); f.select() }
  })()`)
  for (const [index, name] of names.entries()) {
    await device.evaluate(`window.__rename(${index})`)
    await device.page('Input.insertText', { text: name })
  }
  for (const buyIns of [1, 2, 3, 4]) {
    void buyIns
    await device.tap('Buy in $20')
  }
  await device.tap('Rebuy $20') // Ann is in for $40
  // $100 on the table is 10,000 chips.
  for (const [name, count] of [
    ['Ann', 0],
    ['Ben', 5500],
    ['Cal', 2500],
    ['Dee', 1900],
  ])
    await device.type(`Chips ${name} has at the end`, count)
  await device.seesText('100 chips missing')
  check.pass('Poker: a chip mismatch is called out before anyone pays')
  await shoot('poker-mismatch', '/poker', { stay: true, scrollTo: 'Results' })
  await device.type('Chips Dee has at the end', 2000)
  await device.waitFor(`document.querySelectorAll('[aria-label="Payments"] li').length > 0`)
  check.equal('Poker: rebuys settle to the cent', await device.evaluate(NETS), {
    Ann: -4000,
    Ben: 3500,
    Cal: 500,
    Dee: 0,
  })
  check.equal('Poker: fewest payments', await device.evaluate(PAYMENTS), [
    'Ann pays Ben $35.00',
    'Ann pays Cal $5.00',
  ])
  await shoot('poker', '/poker', { stay: true, scrollTo: 'Results' })
}

/** A 25 minute session that ends with no signal, gets a note, and syncs when the signal is back. */
export async function focus({ device, origin, check, shoot }) {
  await device.open(`${origin}/focus`)
  await device.waitFor(`navigator.serviceWorker.controller !== null`)
  await device.waitFor(
    `caches.open('vr-1').then(async (c) => (await c.keys()).some((r) => r.url.includes('FocusPage')))`,
  )
  await device.tap('Start')
  await device.waitFor(`document.title.startsWith('2')`)
  await shoot('focus', '/focus', { stay: true })
  await device.setOffline(true)
  // The timer is only timestamps, so moving the start back is the same as waiting 25 minutes.
  await device.evaluate(`(() => {
    const timer = JSON.parse(localStorage.getItem('vr-focus-timer'))
    localStorage.setItem('vr-focus-timer', JSON.stringify({ ...timer, startedAtMs: timer.startedAtMs - 25 * 60_000 }))
  })()`)
  await device.page('Page.reload')
  await device.seesText('Focus done. Nice.')
  check.pass('Focus: the page opens with no signal, and the session finishes by itself')
  await device.evaluate(`document.querySelector('main textarea').focus()`)
  await device.page('Input.insertText', { text: 'Wrote the settlement tests' })
  await device.seesText('Saved on this device')
  await device.setOffline(false)
  await device.evaluate(`window.dispatchEvent(new Event('online'))`)
  await device.waitFor(
    `[...document.querySelectorAll('main li p span')].some((s) => s.innerText === 'Saved')`,
    15_000,
  )
  const { sessions } = await device.evaluate(`fetch('/api/focus/sessions').then((r) => r.json())`)
  check.equal(
    'Focus: the offline session reached the server with its note',
    sessions.map((s) => [s.kind, s.actualS, s.note]),
    [['focus', 1500, 'Wrote the settlement tests']],
  )
  await shoot('focus-log', '/focus', { scrollTo: 'Log' })
}

const RESULT = `document.querySelector('dialog[open] .text-6xl')?.innerText`
const SAVED = `/#\\d+ this week, #\\d+ all time/.test(document.querySelector('dialog[open]')?.innerText)`

async function openGame(device, origin, slug, title) {
  await device.open(`${origin}/arcade/g/${slug}`)
  await device.waitFor(`!!document.querySelector('section[aria-label="${title}"] canvas')`)
  await sleep(300) // the feed settles on the game
  return (x, y) =>
    device.evaluate(`(() => {
      const box = document.querySelector('section[aria-label="${title}"] canvas').getBoundingClientRect()
      return { x: box.left + box.width * ${x}, y: box.top + box.height * ${y}, bottom: box.bottom, right: box.right }
    })()`)
}

export async function dendriteDodge({ device, origin, check, shoot }) {
  const at = await openGame(device, origin, 'dendrite-dodge', 'Dendrite Dodge')
  await shoot('arcade', '/arcade/g/dendrite-dodge', { stay: true })
  const center = await at(0.5, 0.5)
  await device.press(center)
  await sleep(900)
  await device.release(center)
  await device.waitFor(SAVED)
  check.pass(`Arcade: Dendrite Dodge plays to the end and saves (${await device.evaluate(RESULT)})`)
  await shoot('arcade-result', '/arcade/g/dendrite-dodge', { stay: true })
  await device.evaluate(
    `Object.defineProperty(navigator, 'share', { value: async ({ url }) => { window.__url = url } })`,
  )
  const score = await device.evaluate(RESULT)
  await device.tap('Challenge')
  const seen = await preview(await device.waitFor('window.__url'))
  check.equal(
    'Arcade: a challenge link shows the score',
    [seen.title, seen.size],
    [`${score} in Dendrite Dodge. Beat that.`, 1200],
  )
}

export async function fastCharger({ device, origin, check }) {
  const at = await openGame(device, origin, 'fast-charger', 'The Fast Charger')
  const button = await at(0.5, 0.5)
  await device.tapAt(button)
  await sleep(1000)
  await device.tapAt(button)
  await device.waitFor(SAVED)
  check.pass(
    `Arcade: The Fast Charger plays to the end and saves (${await device.evaluate(RESULT)})`,
  )
}

export async function lithiumPlating({ device, origin, check }) {
  await device.resize({ width: 1280, height: 860, isPhone: false })
  const at = await openGame(device, origin, 'lithium-plating', 'Lithium Plating')
  const { bottom } = await at(0, 0)
  check.equal('Arcade: Lithium Plating fits on a laptop screen', bottom <= 860, true)
  for (let drop = 0; drop < 60 && !(await device.evaluate(RESULT)); drop += 1) {
    await device.key(' ', 'Space')
    await sleep(160)
  }
  await device.waitFor(SAVED)
  check.pass(
    `Arcade: Lithium Plating plays to the end and saves (${await device.evaluate(RESULT)})`,
  )
}

/** A phone in Safari, with the address bar taking its share of the height. */
export async function lithiumOnPhone({ device, origin, check }) {
  await device.resize({ width: 393, height: 660, isPhone: true })
  const at = await openGame(device, origin, 'lithium-plating', 'Lithium Plating')
  const { spills, touching } = await device.evaluate(`(() => {
    const screen = document.querySelector('section[aria-label="Lithium Plating"] .game-screen')
    const frame = screen.getBoundingClientRect()
    const inside = [...screen.querySelectorAll('div, canvas')].map((part) => part.getBoundingClientRect())
    const board = screen.querySelector('canvas').getBoundingClientRect()
    const words = [...screen.querySelectorAll('.font-mono, .font-semibold')].map((part) => part.getBoundingClientRect())
    return {
      spills: inside.some((box) => box.left < frame.left || box.right > frame.right || box.bottom > frame.bottom),
      touching: words.some((box) => box.right > board.left && box.left < board.right),
    }
  })()`)
  check.equal(
    'Arcade: Lithium Plating score and clock stay clear of the board',
    [spills, touching],
    [false, false],
  )
  await device.screenshot(LITHIUM_PICTURE)
  await device.tapAt(await at(0.5, 0.5))
  await device.waitFor(
    `/5\\ds/.test(document.querySelector('section[aria-label="Lithium Plating"]').innerText)`,
  )
  check.pass('Arcade: Lithium Plating starts with a tap on a phone')
}

export async function heatSink({ device, origin, check, shoot }) {
  const at = await openGame(device, origin, 'heat-sink', 'Heat Sink')
  await device.tapAt(await at(0.5, 0.5))
  await sleep(1500)
  await shoot('heat-sink', null, { stay: true })
  // Cool every cell once, so this run lasts clearly longer than the next one.
  for (const y of [0.2, 0.5, 0.8])
    for (const x of [0.2, 0.5, 0.8]) await device.tapAt(await at(x, y))
  await device.waitFor(SAVED, 20_000)
  const best = await device.evaluate(RESULT)
  check.pass(`Arcade: Heat Sink plays to the end and saves (${best})`)

  await device.tap('Play again')
  await sleep(300)
  await device.tapAt(await at(0.2, 0.2))
  await device.waitFor(SAVED, 20_000)
  const said = await device.evaluate(`document.querySelector('dialog[open]').innerText`)
  check.equal(
    'Arcade: a lower score says which score still counts',
    said.includes(`Your best this week is still ${best}.`),
    true,
  )
}

/** Reads the board from the running game, finds a path, and taps it into place. */
function pipeTaps() {
  const canvas = document.querySelector('section[aria-label="Ion Flow"] canvas')
  const fiberKey = Object.keys(canvas).find((key) => key.startsWith('__reactFiber'))
  let grid = null
  for (let fiber = canvas[fiberKey]; fiber && !grid; fiber = fiber.return)
    for (let hook = fiber.memoizedState; hook && typeof hook === 'object'; hook = hook.next) {
      const value = hook.memoizedState?.current
      if (Array.isArray(value) && value.length === 5 && value[0]?.[0]?.type) grid = value
    }
  const BASE = { straight: [1, 3], corner: [0, 1], t: [0, 1, 3], cross: [0, 1, 2, 3] }
  const MOVE = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
  ]
  const turnsFor = (tile, a, b) =>
    [0, 1, 2, 3].find((turn) => {
      const open = BASE[tile.type].map((d) => (d + tile.rotation + turn) % 4)
      return open.includes(a) && open.includes(b)
    })
  const seen = new Set()
  const walk = (r, c, from) => {
    const key = `${r},${c}`
    if (r < 0 || c < 0 || r > 4 || c > 4 || seen.has(key)) return null
    seen.add(key)
    for (const to of [1, 0, 2, 3]) {
      if (to === from) continue
      const turns = turnsFor(grid[r][c], from, to)
      if (turns === undefined) continue
      if (r === 2 && c === 4 && to === 1) return [[r, c, turns]]
      const rest = walk(r + MOVE[to][0], c + MOVE[to][1], (to + 2) % 4)
      if (rest) return [[r, c, turns], ...rest]
    }
    seen.delete(key)
    return null
  }
  return walk(2, 0, 3)
}

/** Solves one board. Returns its score, whether it was saved, and how many tiles were on the path. */
async function solveIonFlow(device, origin) {
  let taps = null
  let at = null
  // Skips boards with no answer, and lucky ones: under a second is refused on purpose.
  for (
    let tries = 0;
    tries < 12 && !(taps?.reduce((sum, [, , turns]) => sum + turns, 0) >= 6);
    tries += 1
  ) {
    at = await openGame(device, origin, 'electrolyte-flow', 'Ion Flow')
    taps = await device.evaluate(`(${pipeTaps})()`)
  }
  await sleep(200)
  let isFirst = true
  for (const [row, col, turns] of taps) {
    for (const turn of range(turns)) {
      void turn
      await device.tapAt(await at((50 + col * 100 + 50) / 600, (50 + row * 100 + 50) / 600))
      await sleep(isFirst ? 1100 : 260) // a board solved in under a second is refused
      isFirst = false
    }
  }
  await device.waitFor(`!!(${RESULT})`)
  const isSaved = await device.waitFor(SAVED, 4000).catch(() => false)
  return { score: await device.evaluate(RESULT), isSaved, tiles: taps.length }
}

export async function electrolyteFlow({ device, origin, check }) {
  let run = await solveIonFlow(device, origin)
  // Some boards join up another way on the first tap. The server refuses those on purpose.
  for (let tries = 0; tries < 3 && parseFloat(run.score) < 1; tries += 1)
    run = await solveIonFlow(device, origin)
  check.equal(
    `Arcade: Ion Flow is solved and saves (${run.score}, ${run.tiles} tiles)`,
    run.isSaved,
    true,
  )
}

export async function forgedScore({ device, origin, check, shoot }) {
  await device.open(`${origin}/arcade`)
  const post = `(path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }))`
  const attempts = await device.evaluate(`(async () => {
    const post = ${post}
    const ticket = (await post('/api/arcade/plays', { gameId: 'dendrite-dodge' })).body
    const tooFast = await post('/api/arcade/scores', { ...ticket, result: { score: 500, durationMs: 500000 } })
    const again = await post('/api/arcade/scores', { ...ticket, result: { score: 1, durationMs: 10 } })
    const madeUp = await post('/api/arcade/scores', { playId: 1, nonce: 'made-up', result: { score: 500, durationMs: 1 } })
    const board = await fetch('/api/arcade/leaderboard?game=dendrite-dodge&scope=week').then((r) => r.json())
    return { statuses: [tooFast.status, again.status, madeUp.status], hasFake: board.rows.some((row) => row.score >= 500) }
  })()`)
  check.equal(
    'Arcade: forged, repeated and made-up scores are refused',
    [attempts.statuses.every((status) => status >= 400 && status < 500), attempts.hasFake],
    [true, false],
  )
  await shoot('leaderboards', '/arcade/leaderboard')
}

export async function forge({ device, origin, check, shoot }) {
  await device.open(`${origin}/arcade/forge`)
  await device.type('Your game idea', 'Stack battery cells as high as you can')
  await shoot('forge', '/arcade/forge', { stay: true })
  await device.tap('Build it')
  await device.seesText('lines so far')
  await shoot('forge-building', '/arcade/forge', { stay: true, isOnePicture: true })
  await device.waitFor(`/^\\/arcade\\/forge\\/.+/.test(location.pathname)`, 20_000)
  await device.waitFor(`!!document.querySelector('iframe')`)
  await sleep(700)
  const middle = await device.evaluate(`window.__center(document.querySelector('iframe'))`)
  for (let tap = 0; tap < 60 && !(await device.evaluate(RESULT)); tap += 1) {
    await device.tapAt(middle)
    if (tap === 1) await shoot('forge-game', null, { stay: true })
    await sleep(330)
  }
  await device.waitFor(SAVED)
  check.pass(
    `Forge: a sentence becomes a game that plays and saves (${await device.evaluate(RESULT)})`,
  )
}

/** The demo under "Make a game", for people who arrive before anyone has made one. */
export async function forgeDemo({ device, origin, check, shoot }) {
  await device.open(`${origin}/arcade/forge`)
  await device.seesText('Lemon Drop')
  check.equal(
    'Forge: the demo is credited to Alameda Landing',
    await device.evaluate(
      `[...document.querySelectorAll('main li a')].at(-1).innerText.replace(/\\s+/g, ' ').trim()`,
    ),
    'Lemon Drop Alameda Landing',
  )
  await device.tap('Lemon Drop', { isExact: false })
  await device.waitFor(`!!document.querySelector('iframe')`)
  await sleep(700)
  await device.tapAt(await device.evaluate(`window.__center(document.querySelector('iframe'))`))
  await sleep(1700)
  await shoot('lemon-drop', null, { stay: true })
  await device.waitFor(SAVED, 20_000)
  check.pass(`Forge: the demo plays to the end and saves (${await device.evaluate(RESULT)})`)
  await device.open(`${origin}/arcade/forge`)
  check.equal(
    'Forge: Heat Sink is only in the arcade now',
    await device.evaluate(`document.querySelector('main').innerText.includes('Heat Sink')`),
    false,
  )
}

export async function hostileForge({ device, origin, check, canary, addForgeGame }) {
  const code = readFileSync(new URL('./hostile-game.js', import.meta.url), 'utf8')
  const publicId = await addForgeGame(code.replaceAll('CANARY', canary.url))
  await device.page('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('secret', 'x'); window.addEventListener('message', (e) => { if (e.data?.type === 'hostile-report') window.__report = e.data.report })`,
  })
  const address = `${origin}/arcade/forge/${publicId}`
  await device.open(address)
  const report = await device.waitFor(`window.__report`)
  await sleep(1200) // time for the last escape, sending its own frame elsewhere
  const escaped = Object.entries(report).filter(([, outcome]) => outcome.startsWith('GOT'))
  check.equal(
    `Sandbox: a hostile game got none of ${Object.keys(report).length} things it tried`,
    escaped,
    [],
  )
  check.equal('Sandbox: nothing left the browser', canary.hits, [])
  check.equal(
    'Sandbox: the page around the game did not move',
    await device.evaluate('location.href'),
    address,
  )
  device.problems.length = 0 // blocked attempts are logged as errors, which is the point
}

export async function welcome({ device, origin, check, shoot }) {
  await device.open(`${origin}/`)
  await device.seesText('Hi. You are')
  const nameOf = `document.querySelector('header button').innerText.split('\\n').at(-1)`
  const name = await device.evaluate(nameOf)
  check.equal('Welcome: a new device gets a neighborhood name', name.length > 2, true)
  await device.open(`${origin}/`)
  await device.seesText(`Hi. You are ${name}.`) // still the same visit (DEC-002)
  check.pass('Welcome: the same device keeps its name')
  await device.resize({ width: 375, height: 667, isPhone: true })
  const shortened = await device.evaluate(`(() => {
    const label = document.querySelector('header button span:last-child')
    const before = label.textContent
    const tooLong = ${JSON.stringify(NEIGHBORHOODS)}.filter((name) => {
      label.textContent = name
      return label.scrollWidth > label.clientWidth
    })
    label.textContent = before
    return tooLong
  })()`)
  check.equal('Welcome: every neighborhood name fits the top bar at 375px', shortened, [])
  await device.resize({ width: 390, height: 844, isPhone: true })
  check.equal(
    'Welcome: light is the default, even on a dark phone',
    await device.evaluate(`document.documentElement.dataset.theme`),
    'light',
  )
  check.equal(
    'Welcome: every page but About is a tab on a phone',
    await device.evaluate(
      `[...document.querySelectorAll('nav')].at(-1).innerText.split('\\n').filter(Boolean)`,
    ),
    ['Home', 'Arcade', 'Golf', 'Poker', 'Focus', 'Odds'],
  )
  await device.tap(await device.evaluate(`document.querySelector('header button').textContent`))
  check.equal(
    'Welcome: the name opens only you and how it looks',
    await device.evaluate(
      `[...document.querySelectorAll('dialog button, dialog a')].map((item) => item.textContent)`,
    ),
    ['', 'Light', 'Dark', 'Match system'],
  )
  check.equal(
    'Welcome: opening it puts no ring around Close',
    await device.evaluate('document.activeElement.tagName'),
    'H2',
  )
  await device.screenshot('.scratch/showcase/you-sheet.jpg')
  await device.open(`${origin}/about`)
  await shoot('about', '/about')
}

/** Linking a browser with the real command's link, then the page only that browser can see. */
export async function owner({ device, origin, check, shoot, makeOwnerCode }) {
  const link = `${origin}/owner/link#${makeOwnerCode()}`
  // What a chat app does with the link: opens it, more than once, without pressing anything.
  for (let i = 0; i < 2; i += 1) await fetch(link).then((r) => r.text())
  await device.open(`${origin}/owner`)
  await device.seesText('Nothing here')
  check.pass('Owner: a visitor finds nothing at the owner page')
  await device.open(link)
  await device.seesText('goes back in the pot')
  await shoot('owner-link', null, { stay: true })
  await device.tap('Make this browser Alameda Landing')
  await device.waitFor(`location.pathname === '/owner'`)
  await device.seesText('(this one)')
  check.equal(
    'Owner: a preview does not use up the link, and the button makes this Alameda Landing',
    await device.evaluate(`document.querySelector('header button').innerText.split('\\n').at(-1)`),
    'Alameda Landing',
  )
  await device.open(link)
  await device.seesText('This browser is linked.')
  await device.open(`${origin}/owner`)
  await device.seesText('(this one)')
  await shoot('owner', '/owner')
}

/** Hearts on an arcade game and a made game. */
export async function likes({ device, origin, check, shoot }) {
  const heart = `document.querySelector('button[aria-label^="Like, "]')`
  const state = () =>
    device.evaluate(`[${heart}.getAttribute('aria-label'), ${heart}.getAttribute('aria-pressed')]`)
  for (const path of ['/arcade/g/heat-sink', '/arcade/forge/lemon-drop']) {
    await device.open(origin + path)
    await device.waitFor(`${heart} && !${heart}.disabled`)
    await device.tap('Like, 0 likes')
    await device.waitFor(`${heart}.getAttribute('aria-pressed') === 'true'`)
    await sleep(300)
    await device.open(origin + path)
    await device.waitFor(`${heart} && !${heart}.disabled`)
    check.equal(`Likes: a heart on ${path} is still there after a reload`, await state(), [
      'Like, 1 like',
      'true',
    ])
    if (path.includes('heat-sink')) await shoot('arcade-liked', null, { stay: true })
    else await shoot('made-game-liked', null, { stay: true })
    await device.tap('Like, 1 like')
    await device.waitFor(`${heart}.getAttribute('aria-pressed') === 'false'`)
    check.equal(`Likes: a second tap on ${path} takes it back`, await state(), [
      'Like, 0 likes',
      'false',
    ])
  }
  // The widest counts there can be, on the narrowest phone.
  await device.resize({ width: 375, height: 667, isPhone: true })
  const row = await device.evaluate(`(() => {
    const buttons = [...${heart}.parentElement.children]
    for (const button of buttons.slice(0, 2)) button.lastChild.textContent = '889K'
    return [buttons[0].getBoundingClientRect().left >= 0, buttons.at(-1).getBoundingClientRect().right <= 375]
  })()`)
  check.equal('Likes: huge counts still fit a small phone', row, [true, true])
  await device.open(`${origin}/arcade/g/heat-sink`)
  await device.tap('Science')
  await device.seesText('Scored by')
  check.pass('Arcade: Science still opens')
}

/** Comments from writing one to reporting, hiding, reviewing and turning them all off. */
export async function comments({ device, origin, check, shoot, makeOwnerCode }) {
  const address = `${origin}/arcade/g/heat-sink`
  const open = async (count) => {
    await device.open(address)
    await device.waitFor(
      `!!document.querySelector('button[aria-label^="Comments"]:not(:disabled)')`,
    )
    await device.tap(`Comments, ${count}`)
    await device.waitFor(`!!document.querySelector('dialog li')`)
  }
  const list = () => device.evaluate(`document.querySelector('dialog ul').innerText`)
  /** Another person, without a browser of their own. */
  const person = async (n) => {
    const send = (path, body, token) =>
      fetch(origin + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': `10.8.0.${n}`,
          ...(token ? { 'x-vr-device': token } : {}),
        },
        body: JSON.stringify(body),
      }).then((response) => response.json())
    const { token } = await send('/api/visit', { path: '/' })
    return (path, body) => send(path, body, token)
  }
  await open(0)
  await device.seesText('No comments yet')
  await device.type('Your comment', 'more at example.com')
  await device.tap('Post')
  await device.seesText('Links are not allowed here.')
  await device.type('Your comment', '<img src=x onerror=alert(1)> 31 seconds, beat that 🔥')
  await device.tap('Post')
  await device.seesText('(you)')
  check.equal(
    'Comments: a link is refused, and code is shown as plain text',
    await device.evaluate(
      `[document.querySelector('dialog ul').innerText.includes('<img src=x onerror=alert(1)>'), document.querySelectorAll('dialog ul img').length]`,
    ),
    [true, 0],
  )
  const [first, second] = [await person(1), await person(2)]
  const say = (from, body) => from('/api/arcade/comments', { gameId: 'heat-sink', body })
  await say(first, 'The middle cell always gets me.')
  const rude = await say(second, 'This one is rude.')
  await open(3)
  await shoot('comments', null, { stay: true })
  await device.tap('Report')
  await device.tap('Sure?')
  await device.seesText('Thanks. We will take a look.')
  await first('/api/arcade/comment-action', { action: 'report', id: rude.id })
  await open(2)
  check.equal('Comments: two reports hide one', (await list()).includes('rude'), false)

  await device.open(`${origin}/owner/link#${makeOwnerCode()}`)
  await device.tap('Make this browser Alameda Landing')
  await device.seesText('This one is rude.')
  await shoot('owner-comments', '/owner')
  await device.tap('Keep')
  await device.seesText('Nothing to look at.')
  await open(3)
  check.equal('Comments: the owner can bring it back', (await list()).includes('rude'), true)
  await device.tap('Delete')
  await device.tap('Sure?')
  await device.waitFor(`document.querySelectorAll('dialog ul li').length === 2`)
  check.pass('Comments: the owner can delete one')

  await device.open(`${origin}/owner`)
  await device.tap('Comments', { isExact: false })
  await device.seesText('Off everywhere')
  await device.open(address)
  await device.waitFor(`!!document.querySelector('button[aria-label^="Like, "]:not(:disabled)')`)
  check.equal(
    'Comments: turned off, they are gone from the games',
    await device.evaluate(
      `document.querySelectorAll('[aria-label="Heat Sink"] button[aria-label^="Comments"]').length`,
    ),
    0,
  )
  await device.open(`${origin}/owner`)
  await device.tap('Comments', { isExact: false })
  await device.seesText('On for every game')
}

/** A maker changes a game: draft, try it, use it, rename, go back, delete. */
export async function makerEdits({ device, origin, check, shoot }) {
  const playToTheEnd = async () => {
    await device.waitFor(`!!document.querySelector('iframe')`)
    await sleep(700)
    const middle = await device.evaluate(`window.__center(document.querySelector('iframe'))`)
    for (let tap = 0; tap < 60 && !(await device.evaluate(RESULT)); tap += 1) {
      await device.tapAt(middle)
      await sleep(330)
    }
  }
  await device.open(`${origin}/arcade/forge`)
  await device.type('Your game idea', 'Stack battery cells as high as you can')
  await device.tap('Build it')
  await device.waitFor(`/^\\/arcade\\/forge\\/.+/.test(location.pathname)`, 20_000)
  const path = await device.evaluate('location.pathname')
  await device.seesText('Edit your game')
  await shoot('maker-game', null, { stay: true })
  await device.tap('Edit your game')
  await device.type('What should change?', 'Swipe down to drop a cell instead of tapping')
  await shoot('maker-edit', null, { stay: true })
  await device.tap('Make a draft')
  await device.seesText('lines so far')
  await device.waitFor(`location.pathname.endsWith('/draft')`, 20_000)
  await device.seesText('Swipe down to drop each battery cell.')
  await playToTheEnd()
  await device.seesText('Drafts do not save scores.')
  await device.tap('Play again')
  await sleep(300)
  await shoot('maker-draft', null, { stay: true })
  const asVisitor = await fetch(`${origin}/api${path.replace('/arcade', '')}`).then((r) => r.json())
  check.equal(
    'Edit: everyone else keeps the old version while there is a draft',
    [asVisitor.version, asVisitor.spec.verb, asVisitor.maker],
    [1, 'tap', null],
  )
  await device.tap('Change more')
  await device.seesText('Change this draft')
  await device.tap('Close')
  await device.tap('Use this version')
  await device.waitFor(`location.pathname === '${path}'`)
  await device.seesText('Swipe down to drop each battery cell.')
  await playToTheEnd()
  await device.waitFor(SAVED)
  check.pass('Edit: the new version is out, plays and saves to its own leaderboard')
  await device.tap('Close')

  await device.tap('Edit your game')
  await device.type('Name', 'Tower of Cells')
  await device.tap('Save')
  await device.waitFor(`document.querySelector('h1')?.innerText === 'Tower of Cells'`)
  check.pass('Edit: a new name shows right away')
  await device.tap('Edit your game')
  await shoot('maker-tools', null, { stay: true })
  await device.tap('Go back a version')
  await device.tap('Go back, with its scores?')
  await device.seesText('Tap to drop each battery cell')
  check.pass('Edit: going back brings the old version, with the new name')
  await device.open(`${origin}/arcade/forge`)
  await device.seesText('Your games')
  await shoot('maker-list', null, { stay: true, scrollTo: 'Your games' })

  await device.open(origin + path)
  await device.tap('Edit your game')
  await device.tap('Delete game')
  await device.tap('Delete it for good?')
  await device.waitFor(`location.pathname === '/arcade/forge'`)
  await device.open(origin + path)
  await device.seesText('it was taken down')
  check.pass('Edit: a deleted game is gone')
  device.problems.length = 0 // the page logs the 404 that was just asked for
}
