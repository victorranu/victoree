// Plays through the whole site in a real browser, checks what matters, and takes the pictures in
// docs/screenshots. Run it with `npm run showcase`. It builds first, uses its own database, and a
// stand-in for Claude, so it costs nothing and touches no real data. Add names to run only some
// parts: `npm run showcase -- golfRound poker`.
import { createClient } from '@libsql/client'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { answer } from './showcase/answers.mjs'
import { DESKTOP, launchChrome, PHONE, sleep } from './showcase/browser.mjs'
import * as flows from './showcase/flows.mjs'
import { startFakeClaude } from './fake-claude.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const WORK = resolve(ROOT, '.scratch/showcase')
const PICTURES = resolve(ROOT, 'docs/screenshots')
const PORT = 4174
const ORIGIN = `http://localhost:${PORT}`

const failures = []
const check = {
  pass: (name) => console.log(`  ok    ${name}`),
  fail(name, detail) {
    failures.push(name)
    console.log(`  FAIL  ${name}\n        ${detail}`)
  },
  equal(name, actual, expected) {
    if (isDeepStrictEqual(actual, expected)) check.pass(name)
    else check.fail(name, `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`)
  },
}

/** Counts every visit. A sandboxed game that reaches it has escaped. */
async function startCanary() {
  const hits = []
  const server = createServer((req, res) => {
    hits.push(req.url)
    res.end()
  })
  server.on('upgrade', (req, socket) => {
    hits.push(req.url)
    socket.destroy()
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${server.address().port}`, hits, close: () => server.close() }
}

async function startSite(claudeUrl) {
  const envFile = `${WORK}/env`
  writeFileSync(
    envFile,
    [
      `TURSO_DATABASE_URL=file:${WORK}/showcase.db`,
      `ANTHROPIC_BASE_URL=${claudeUrl}`,
      'ANTHROPIC_API_KEY=not-a-real-key',
      'IP_HASH_SALT=showcase',
    ].join('\n'),
  )
  const site = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    env: { ...process.env, VR_ENV_FILE: envFile },
    stdio: ['ignore', 'ignore', 'inherit'],
    detached: true,
  })
  for (let tries = 0; tries < 150; tries += 1) {
    if (site.exitCode !== null) throw new Error('The site did not start')
    if (
      await fetch(ORIGIN).then(
        (r) => r.ok,
        () => false,
      )
    )
      return site
    await sleep(100)
  }
  throw new Error('The site took too long to start')
}

async function addForgeGame(code) {
  const db = createClient({ url: `file:${WORK}/showcase.db` })
  const spec = {
    title: 'Hostile Game',
    instructions: 'Tries to get out.',
    verb: 'tap',
    ending: 'failure',
    scoreLabel: 'Score',
    scoreUnit: '',
    direction: 'desc',
    design: 'x',
  }
  await db.execute({
    sql: `INSERT INTO forge_games (public_id, prompt, spec, code, status, created_at) VALUES (?, ?, ?, ?, 'ready', ?)`,
    args: ['hostile-game', 'x', JSON.stringify(spec), code, Date.now()],
  })
  db.close()
  return 'hostile-game'
}

/** Pictures in both themes at both sizes, checking each time that nothing spills off the side. */
function photographer(device, size) {
  return async (name, path, { stay = false, scrollTo = null, isOnePicture = false } = {}) => {
    if (!stay) await device.open(ORIGIN + path)
    await sleep(350) // entrance animations
    const before = await device.evaluate('scrollY')
    for (const [label, dimensions] of isOnePicture
      ? [['phone', size]]
      : Object.entries({ phone: PHONE, desktop: DESKTOP })) {
      if (!isOnePicture) await device.resize(dimensions)
      for (const theme of isOnePicture ? ['light'] : ['light', 'dark']) {
        await device.evaluate(`document.documentElement.dataset.theme = '${theme}'`)
        await device.evaluate(
          scrollTo
            ? `document.querySelector('[aria-label="${scrollTo}"]').scrollIntoView({ block: 'center', behavior: 'instant' })`
            : `window.scrollTo({ top: 0, behavior: 'instant' })`,
        )
        await sleep(isOnePicture ? 0 : 200)
        await device.screenshot(`${PICTURES}/${name}-${label}-${theme}.jpg`)
      }
      const spill = await device.evaluate('document.documentElement.scrollWidth - innerWidth')
      if (spill > 0) check.fail(`${name} fits at ${dimensions.width}px`, `${spill}px too wide`)
    }
    await device.evaluate(`document.documentElement.dataset.theme = 'light'`)
    if (!isOnePicture) await device.resize(size)
    await device.evaluate(`window.scrollTo({ top: ${before}, behavior: 'instant' })`)
    await sleep(100)
  }
}

async function run() {
  const startedAt = Date.now()
  rmSync(WORK, { recursive: true, force: true }) // this script's own scratch folder
  mkdirSync(WORK, { recursive: true })
  mkdirSync(PICTURES, { recursive: true })
  if (
    spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] })
      .status !== 0
  )
    throw new Error('The build failed')

  const canary = await startCanary()
  const claude = await startFakeClaude(answer)
  const [site, chrome] = await Promise.all([startSite(claude.url), launchChrome(`${WORK}/chrome`)])
  const runFlow = async ([name, flow]) => {
    const device = await chrome.newDevice(PHONE)
    try {
      await flow({
        device,
        origin: ORIGIN,
        check,
        canary,
        addForgeGame,
        workDir: WORK,
        shoot: photographer(device, PHONE),
      })
      const problems = device.problems.filter(
        // Losing signal and refused scores are part of the tests.
        (text) => !/ERR_INTERNET_DISCONNECTED|status of 4\d\d/.test(text),
      )
      if (problems.length > 0) check.fail(`${name}: no errors in the browser`, problems.join('\n'))
    } catch (error) {
      check.fail(name, error.stack)
      await device.screenshot(`${WORK}/failed-${name}.jpg`).catch(() => {})
    }
  }
  try {
    // Separate people at the same time, a few at once so games still run at full speed.
    const { welcome, odds, ...rest } = flows
    const only = process.argv.slice(2)
    const queue = Object.entries({ welcome, odds, ...rest }).filter(
      ([name]) => only.length === 0 || only.includes(name),
    )
    const worker = async () => {
      while (queue.length > 0) await runFlow(queue.shift())
    }
    await Promise.all(Array.from({ length: 4 }, worker))
    // Last, so the front page has scores to show.
    const isHomeWanted = only.length === 0 || only.includes('home')
    if (isHomeWanted)
      await runFlow([
        'home',
        async ({ device, shoot }) => {
          await device.open(`${ORIGIN}/`)
          await device.seesText('This week’s leaders')
          await shoot('home', '/')
          await shoot('leaderboards', '/arcade/leaderboard')
        },
      ])
  } finally {
    await chrome.close()
    process.kill(-site.pid)
    canary.close()
    await claude.close()
  }
  const seconds = Math.round((Date.now() - startedAt) / 1000)
  console.log(
    failures.length === 0
      ? `\nEverything passed in ${seconds}s.`
      : `\n${failures.length} failed, ${seconds}s.`,
  )
  process.exitCode = failures.length === 0 ? 0 : 1
}

await run()
