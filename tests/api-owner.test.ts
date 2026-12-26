import { createHash, randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { GET as leaderboard } from '../api/_lib/arcade/leaderboard.js'
import { POST as startPlay } from '../api/_lib/arcade/plays.js'
import { POST as submit } from '../api/_lib/arcade/scores.js'
import { GET as sessions, POST as saveSessions } from '../api/focus/sessions.js'
import { GET as getGame } from '../api/forge/[id].js'
import { GET as overview, POST as act } from '../api/owner/index.js'
import { POST as link } from '../api/owner/link.js'
import { POST as visit } from '../api/visit.js'
import { browserLabel } from '../shared/browser-label.js'
import { OWNER_NEIGHBORHOOD } from '../shared/neighborhoods.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const MINUTE = 60_000
const db = () => getDb()

const come = async (token: string) =>
  (await call(visit, '/api/visit', { token, body: { path: '/' } })).body
async function newCode(): Promise<string> {
  const code = randomUUID()
  await db().execute({
    sql: 'INSERT INTO owner_links (code_hash, expires_at) VALUES (?, ?)',
    args: [createHash('sha256').update(code).digest('hex'), Math.floor(Date.now() / 1000) + 600],
  })
  return code
}
const tryLink = (token: string, code: string) =>
  call(link, '/api/owner/link', { token, body: { code } })
async function newOwnerBrowser() {
  const device = await newDevice()
  expect((await tryLink(device.token, await newCode())).status).toBe(200)
  return device
}
async function score(token: string, seconds: number) {
  const ticket = (
    await call(startPlay, '/api/arcade/plays', { token, body: { gameId: 'dendrite-dodge' } })
  ).body
  advanceClock(seconds * 1000 + 3000)
  await call(submit, '/api/arcade/scores', {
    token,
    body: { ...ticket, result: { score: seconds, durationMs: seconds * 1000 } },
  })
}
const saveFocus = (token: string, clientId: string, note: string, updatedAtMs: number) =>
  call(saveSessions, '/api/focus/sessions', {
    token,
    body: {
      sessions: [
        {
          ...{ clientId, kind: 'focus', plannedS: 1500, actualS: 1500, note, updatedAtMs },
          ...{ startedAtMs: 1_000_000, endedAtMs: 2_500_000 },
        },
      ],
    },
  })
const focusLog = async (token: string) =>
  (await call(sessions, '/api/focus/sessions', { token })).body.sessions
const board = async (token: string) =>
  (await call(leaderboard, '/api/arcade/leaderboard?game=dendrite-dodge&scope=week', { token }))
    .body

beforeEach(async () => {
  setClock('2026-12-22T20:00:00Z')
  await db().execute('DELETE FROM rate_limits')
})

describe('a private link', () => {
  it('works once', async () => {
    const code = await newCode()
    const [first, second] = [await newDevice(), await newDevice()]
    expect((await tryLink(first.token, code)).status).toBe(200)
    expect((await tryLink(second.token, code)).body.code).toBe('link_over')
    expect((await come(first.token)).moniker).toBe(OWNER_NEIGHBORHOOD)
    expect(await come(second.token)).toMatchObject({ moniker: second.moniker, isOwner: false })
  })

  it('works for only one of two browsers that open it at the same moment', async () => {
    const code = await newCode()
    const both = await Promise.all([newDevice('10.5.0.1'), newDevice('10.5.0.2')])
    const answers = await Promise.all(both.map((person) => tryLink(person.token, code)))
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 410])
    const people = await Promise.all(both.map((person) => come(person.token)))
    expect(people.filter((person) => person.isOwner)).toHaveLength(1)
  })

  it('ends after 10 minutes, cannot be guessed, and is not used up by a refusal', async () => {
    const { token } = await newDevice()
    const code = await newCode()
    advanceClock(10 * MINUTE)
    expect((await tryLink(token, code)).status).toBe(410)
    expect((await come(token)).isOwner).toBe(false)
    for (let i = 0; i < 9; i += 1) expect((await tryLink(token, `guess-${i}`)).status).toBe(410)
    expect((await tryLink(token, await newCode())).status).toBe(429)
  })

  it('is stored only as a hash', async () => {
    const code = await newCode()
    const { rows } = await db().execute('SELECT * FROM owner_links')
    expect(JSON.stringify(rows)).not.toContain(code)
  })
})

describe('linked browsers', () => {
  it('bring their scores and Focus sessions, then share one name, score and log', async () => {
    const [phone, laptop, rival] = [await newDevice(), await newDevice(), await newDevice()]
    await score(phone.token, 20)
    await score(laptop.token, 40)
    await score(rival.token, 30)
    await saveFocus(phone.token, randomUUID(), 'from the phone', 1)
    await saveFocus(laptop.token, randomUUID(), 'from the laptop', 1)
    await tryLink(laptop.token, await newCode())
    await tryLink(phone.token, await newCode())

    const { rows, you } = await board(phone.token)
    expect(rows.map((row: { moniker: string; score: number }) => [row.moniker, row.score])).toEqual(
      [
        [OWNER_NEIGHBORHOOD, 40],
        [rival.moniker, 30],
      ],
    )
    expect(you.rank).toBe(1)
    for (const { token } of [phone, laptop]) expect(await focusLog(token)).toHaveLength(2)
    await score(phone.token, 50)
    expect((await board(laptop.token)).you).toMatchObject({ rank: 1, score: 50 })
  })

  it('can be unlinked one at a time, and linked again without doubling anything', async () => {
    const [phone, laptop] = [await newOwnerBrowser(), await newOwnerBrowser()]
    const id = randomUUID()
    await saveFocus(phone.token, id, 'first', 1)
    const before = (await focusLog(laptop.token)).length
    const { browsers } = (await call(overview, '/api/owner', { token: laptop.token })).body
    const { rows } = await db().execute({
      sql: 'SELECT id FROM devices WHERE token_hash = ?',
      args: [createHash('sha256').update(phone.token).digest('hex')],
    })
    const lostId = Number(rows[0].id)
    expect(browsers.map((browser: { id: number }) => browser.id)).toContain(lostId)
    expect(browsers.filter((browser: { isThisOne: boolean }) => browser.isThisOne)).toHaveLength(1)
    await call(act, '/api/owner', { token: laptop.token, body: { action: 'unlink', id: lostId } })
    const after = await come(phone.token)
    expect(after).toMatchObject({ isOwner: false })
    expect(after.moniker).not.toBe(OWNER_NEIGHBORHOOD)
    expect(after.moniker).not.toMatch(/~/)
    expect((await call(overview, '/api/owner', { token: phone.token })).status).toBe(403)
    expect((await come(laptop.token)).isOwner).toBe(true)
    expect(await focusLog(phone.token)).toEqual([])

    await saveFocus(phone.token, id, 'edited later', 2)
    await tryLink(phone.token, await newCode())
    const log = await focusLog(laptop.token)
    expect(log).toHaveLength(before)
    expect(log.find((s: { clientId: string }) => s.clientId === id).note).toBe('edited later')
  })

  it('are never freed, and nobody else is ever Alameda Landing', async () => {
    const mine = await newOwnerBrowser()
    advanceClock(500 * 24 * 60 * MINUTE)
    const others = await Promise.all(Array.from({ length: 20 }, (_, i) => newDevice(`10.6.0.${i}`)))
    expect(others.map((person) => person.moniker)).not.toContain(OWNER_NEIGHBORHOOD)
    expect(await come(mine.token)).toMatchObject({ moniker: OWNER_NEIGHBORHOOD, isOwner: true })
  })
})

describe('owner actions', () => {
  const ACTIONS = [
    { action: 'unlink', id: 1 },
    { action: 'block', id: 1 },
    { action: 'unblock', id: 1 },
    { action: 'hideGame', publicId: 'made-by-someone' },
    { action: 'showGame', publicId: 'made-by-someone' },
  ]
  it('are refused for visitors and strangers, every one of them', async () => {
    const { token } = await newDevice()
    const mine = await newOwnerBrowser()
    const look = async () => (await call(overview, '/api/owner', { token: mine.token })).body
    const before = await look()
    for (const body of ACTIONS) {
      expect((await call(act, '/api/owner', { token, body })).status).toBe(403)
      expect((await call(act, '/api/owner', { body })).status).toBe(401)
    }
    expect((await call(overview, '/api/owner', { token })).status).toBe(403)
    expect((await call(overview, '/api/owner')).status).toBe(401)
    // The shared row's name for itself is not a way in either.
    expect((await call(overview, '/api/owner', { token: 'owner' })).status).toBe(401)
    expect(await look()).toEqual(before)
    const bad = await call(act, '/api/owner', { token: mine.token, body: { action: 'toString' } })
    expect(bad.status).toBe(400)
  })

  it('hide and show a made game, and block and unblock its maker', async () => {
    const mine = await newOwnerBrowser()
    const maker = await newDevice()
    await db().execute({
      sql: `INSERT INTO forge_games (public_id, device_id, prompt, spec, code, status, created_at)
            SELECT 'made-by-someone', id, 'x', '{"title":"Stacker"}', 'x', 'ready', 1 FROM devices WHERE moniker = ?`,
      args: [maker.moniker],
    })
    const run = (body: object) => call(act, '/api/owner', { token: mine.token, body })
    const look = async () => (await call(overview, '/api/owner', { token: mine.token })).body
    const open = async () => (await call(getGame, '/api/forge/made-by-someone')).status
    expect(await open()).toBe(200)
    await run({ action: 'hideGame', publicId: 'made-by-someone' })
    expect(await open()).toBe(404)
    const [game] = (await look()).games
    expect(game).toMatchObject({ title: 'Stacker', isHidden: true, maker: maker.moniker })
    await run({ action: 'showGame', publicId: 'made-by-someone' })
    expect(await open()).toBe(200)
    await run({ action: 'block', id: game.makerId })
    expect((await look()).blocked).toEqual([{ id: game.makerId, moniker: maker.moniker }])
    await run({ action: 'unblock', id: game.makerId })
    expect((await look()).blocked).toEqual([])
    const { rows } = await db().execute("SELECT id FROM devices WHERE token_hash = 'owner'")
    expect((await run({ action: 'block', id: Number(rows[0].id) })).status).toBe(400)
  })

  it('name browsers in plain words', () => {
    const iphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
    const mac =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
    expect(browserLabel(iphone)).toBe('iPhone, Safari')
    expect(browserLabel(mac)).toBe('Mac, Chrome')
    expect(browserLabel('')).toBe('Unknown device, unknown browser')
  })
})
