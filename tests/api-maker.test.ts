import { createHash, randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as comments, POST as post } from '../api/_lib/arcade/comments.js'
import { GET as leaderboard } from '../api/_lib/arcade/leaderboard.js'
import { POST as like } from '../api/_lib/arcade/like.js'
import { POST as startPlay } from '../api/_lib/arcade/plays.js'
import { POST as submit } from '../api/_lib/arcade/scores.js'
import { getDb } from '../api/_lib/db.js'
import { gameFromRequest } from '../api/_lib/game-link.js'
import { GET as getGame, POST as change } from '../api/forge/[id].js'
import { GET as listGames, POST as forge } from '../api/forge/index.js'
import { GET as overview, POST as asOwner } from '../api/owner/index.js'
import { POST as link } from '../api/owner/link.js'
import { startFakeClaude, type FakeAnswer } from '../scripts/fake-claude.mjs'
import { parseForgeBoardId } from '../shared/forge.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()

const plan = (instructions: string, extra: object = {}): FakeAnswer => ({
  text: JSON.stringify({
    isAllowed: true,
    reason: '',
    plan: {
      ...{ title: 'Snake', instructions, verb: 'tap', ending: 'failure', scoreLabel: 'Apples' },
      ...{ scoreUnit: '', direction: 'desc', design: 'A snake eats apples.', ...extra },
    },
  }),
})
const code = (mark: string): FakeAnswer => ({
  text: `\`\`\`js\nfunction createGame(wc) { /* ${mark} */ return { update() { wc.gameOver(1) }, draw() {} } }\n\`\`\``,
})

let answers: FakeAnswer[]
let fake: Awaited<ReturnType<typeof startFakeClaude>>
beforeEach(async () => {
  setClock('2026-12-22T20:00:00Z')
  answers = []
  fake = await startFakeClaude(() => answers.shift() ?? { text: '', status: 500 })
  vi.stubEnv('ANTHROPIC_BASE_URL', fake.url)
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await getDb().execute('DELETE FROM rate_limits')
})
afterEach(async () => {
  await fake.close()
  vi.restoreAllMocks()
})

type Person = Awaited<ReturnType<typeof newDevice>>

async function makeGame(maker: Person): Promise<string> {
  answers = [plan('Tap to turn.'), code('v1')]
  const { body } = await call(forge, '/api/forge', {
    token: maker.token,
    body: { prompt: 'The classic snake game' },
  })
  return body.at(-1).publicId
}
const act = (person: Person, id: string, body: object) =>
  call(change, `/api/forge/${id}`, { token: person.token, body })
const see = (id: string, person?: Person) =>
  call(getGame, `/api/forge/${id}`, { token: person?.token })
const draftOf = (id: string, person: Person) =>
  call(getGame, `/api/forge/${id}?draft=1`, { token: person.token })
async function edit(maker: Person, id: string, mark: string) {
  answers = [plan(`Now ${mark}.`), code(mark)]
  return (await act(maker, id, { action: 'edit', change: `Please ${mark}` })).body.at(-1)
}
async function editAndPublish(maker: Person, id: string, mark: string) {
  expect((await edit(maker, id, mark)).type).toBe('done')
  const { id: draftId } = (await draftOf(id, maker)).body
  expect((await act(maker, id, { action: 'publish', draftId })).status).toBe(200)
}
const start = async (person: Person, gameId: string) =>
  call(startPlay, '/api/arcade/plays', { token: person.token, body: { gameId } })
async function finish(person: Person, ticket: object, score: number) {
  advanceClock(5000)
  return call(submit, '/api/arcade/scores', {
    token: person.token,
    body: { ...ticket, result: { score, durationMs: 4000 } },
  })
}
const play = async (person: Person, gameId: string, score: number) =>
  finish(person, (await start(person, gameId)).body, score)
const scoresOn = async (gameId: string) =>
  (await call(leaderboard, `/api/arcade/leaderboard?game=${gameId}&scope=all`)).body.rows.map(
    (row: { score: number }) => row.score,
  )

describe('changing a game', () => {
  it('makes a private draft, and everyone keeps the old version until it is used', async () => {
    const [maker, visitor] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    expect(await edit(maker, id, 'swipe')).toMatchObject({ type: 'done', publicId: id })

    expect((await see(id, visitor)).body).toMatchObject({ version: 1, maker: null })
    expect((await see(id, visitor)).body.code).toContain('v1')
    expect((await see(id, maker)).body.maker).toMatchObject({
      ...{ hasDraft: true, canGoBack: false, editsLeft: 9, editsPerDay: 10 },
    })
    const draft = (await draftOf(id, maker)).body
    expect(draft).toMatchObject({ change: 'Please swipe', spec: { instructions: 'Now swipe.' } })
    expect((await draftOf(id, visitor)).status).toBe(403)

    await act(maker, id, { action: 'publish', draftId: draft.id })
    const { body: game } = await see(id, visitor)
    expect(game).toMatchObject({ version: 2, boardId: `forge:${id}@2`, creator: maker.moniker })
    expect(game.code).toContain('swipe')
    expect((await draftOf(id, maker)).status).toBe(404)
  })

  it('gives the AI the current game and the change, and a second change builds on the first', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await edit(maker, id, 'swipe')
    const [, , planning, building] = fake.requests
    expect(planning.messages[0].content).toMatch(/Tap to turn\.[\s\S]*<change>Please swipe</)
    expect(building.messages[0].content).toMatch(/Please swipe[\s\S]*v1/)
    await edit(maker, id, 'bigger')
    expect(fake.requests.at(-1)!.messages[0].content).toMatch(/\/\* swipe \*\//)
  })

  it('leaves the game and the draft alone when the change is turned down or fails', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await edit(maker, id, 'swipe')
    answers = [{ text: JSON.stringify({ isAllowed: false, reason: 'Let’s not.', plan: null }) }]
    const { body } = await act(maker, id, { action: 'edit', change: 'Add something awful' })
    expect(body.at(-1)).toMatchObject({ type: 'failed', message: 'Let’s not.' })
    expect((await draftOf(id, maker)).body.change).toBe('Please swipe')
    await act(maker, id, { action: 'discard' })
    expect((await see(id, maker)).body).toMatchObject({ version: 1, maker: { hasDraft: false } })
  })

  it('stops at ten a day, counted apart from new games', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    for (let i = 0; i < 10; i += 1) expect((await edit(maker, id, `n${i}`)).type).toBe('done')
    expect((await act(maker, id, { action: 'edit', change: 'one more' })).status).toBe(429)
    const { body } = await call(listGames, '/api/forge', { token: maker.token })
    expect(body).toMatchObject({ left: 2, mine: [{ publicId: id, title: 'Snake' }] })
  })

  it('never puts out a draft the maker has not seen, or the same one twice', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await edit(maker, id, 'first')
    const old = (await draftOf(id, maker)).body.id
    await edit(maker, id, 'second')
    expect((await act(maker, id, { action: 'publish', draftId: old })).status).toBe(409)
    const { id: draftId } = (await draftOf(id, maker)).body
    const both = await Promise.all([
      act(maker, id, { action: 'publish', draftId }),
      act(maker, id, { action: 'publish', draftId }),
    ])
    expect(both.map((answer) => answer.status).sort()).toEqual([200, 409])
    expect((await see(id)).body.version).toBe(2)
  })
})

describe('leaderboards and versions', () => {
  it('start empty for a new version, and come back when the maker goes back', async () => {
    const [maker, visitor] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    await play(visitor, `forge:${id}`, 5)
    expect((await see(id, maker)).body.maker.otherPlayers).toBe(1)
    await editAndPublish(maker, id, 'swipe')
    expect(await scoresOn(`forge:${id}@2`)).toEqual([])
    // Still listed, although nobody has finished the new version yet.
    const { recent } = (await call(listGames, '/api/forge')).body
    expect(recent.map((game: { publicId: string }) => game.publicId)).toContain(id)
    await play(visitor, `forge:${id}@2`, 9)

    expect((await act(maker, id, { action: 'goBack', version: 2 })).status).toBe(200)
    expect((await act(maker, id, { action: 'goBack', version: 2 })).status).toBe(409) // double tap
    const { body } = await see(id, maker)
    expect(body).toMatchObject({ boardId: `forge:${id}`, maker: { canGoBack: false } })
    expect(body.code).toContain('v1')
    expect(await scoresOn(`forge:${id}`)).toEqual([5])

    // The next version gets a number of its own, so version 2's scores never mix with it.
    await editAndPublish(maker, id, 'third')
    expect((await see(id, maker)).body).toMatchObject({ version: 3, maker: { canGoBack: true } })
    await act(maker, id, { action: 'goBack', version: 3 })
    expect((await see(id)).body.version).toBe(1)
  })

  it('keep a run that was already going on the version it was played on', async () => {
    const [maker, visitor] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    const ticket = (await start(visitor, `forge:${id}`)).body
    await editAndPublish(maker, id, 'swipe')
    const saved = await finish(visitor, ticket, 7)
    expect(saved.status).toBe(200)
    expect([await scoresOn(`forge:${id}`), await scoresOn(`forge:${id}@2`)]).toEqual([[7], []])
    // A score link shared before the change still shows the score.
    const shared = await gameFromRequest(
      new Request(`http://localhost/arcade/forge/${id}/score/${saved.body.playId}`),
    )
    expect(shared?.score?.text).toBe('7')
  })

  it('exist only for versions that do', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    for (const board of [`forge:${id}@2`, `forge:${id}@1`, `forge:${id}@02`, 'forge:lemon-drop@2'])
      expect([board, (await start(maker, board)).status]).toEqual([board, 404])
    expect(parseForgeBoardId('forge:lemon-drop@12')).toEqual({
      publicId: 'lemon-drop',
      version: 12,
    })
  })

  it('do not split likes and comments, which stay with the game', async () => {
    const [maker, visitor] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    const { token } = visitor
    const say = (gameId: string) =>
      call(post, '/api/arcade/comments', { token, body: { gameId, body: 'nice' } })
    await say(`forge:${id}`)
    await editAndPublish(maker, id, 'swipe')
    const { body } = await call(comments, `/api/arcade/comments?game=forge:${id}`)
    expect(body.comments).toHaveLength(1)
    expect((await say(`forge:${id}@2`)).status).toBe(404)
    const liked = { gameId: `forge:${id}@2`, isLiked: true }
    expect((await call(like, '/api/arcade/like', { token, body: liked })).status).toBe(404)
  })
})

describe('what a maker controls', () => {
  it('is refused for everyone else, on every action', async () => {
    const [maker, other] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    await edit(maker, id, 'swipe')
    const { id: draftId } = (await draftOf(id, maker)).body
    const calls = fake.requests.length
    for (const body of [
      { action: 'edit', change: 'make it mine' },
      { action: 'publish', draftId },
      { action: 'goBack', version: 1 },
      { action: 'rename', title: 'Mine' },
      { action: 'discard' },
      { action: 'delete' },
    ])
      expect([body.action, (await act(other, id, body)).status]).toEqual([body.action, 403])
    expect((await act(other, 'lemon-drop', { action: 'delete' })).status).toBe(403)
    expect(fake.requests).toHaveLength(calls) // no AI was paid for
    expect((await see(id, maker)).body).toMatchObject({ title: 'Snake', maker: { hasDraft: true } })
  })

  it('renames every version and keeps the scores, but not with a link or nothing at all', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await editAndPublish(maker, id, 'swipe')
    await edit(maker, id, 'bigger')
    for (const title of ['go to example.com', ' \u200b ', 'x'.repeat(41)])
      expect((await act(maker, id, { action: 'rename', title })).status).toBe(422)
    await act(maker, id, { action: 'rename', title: '  Swipe   Snake ' })
    expect((await see(id)).body).toMatchObject({ title: 'Swipe Snake', version: 2 })
    expect((await draftOf(id, maker)).body.title).toBe('Swipe Snake')
    await act(maker, id, { action: 'goBack', version: 2 })
    expect((await see(id)).body.title).toBe('Swipe Snake')
  })

  it('deletes for good, also for the owner page', async () => {
    const [maker, boss] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    await play(maker, `forge:${id}`, 5)
    await linkAsOwner(boss)
    expect((await act(maker, id, { action: 'delete' })).status).toBe(200)
    expect((await see(id, maker)).status).toBe(404)
    expect((await start(maker, `forge:${id}`)).status).toBe(404)
    const lists = (await call(listGames, '/api/forge', { token: maker.token })).body
    expect(JSON.stringify(lists)).not.toContain(id)
    await call(asOwner, '/api/owner', {
      token: boss.token,
      body: { action: 'showGame', publicId: id },
    })
    expect((await see(id, maker)).status).toBe(404)
    const { games } = (await call(overview, '/api/owner', { token: boss.token })).body
    expect(JSON.stringify(games)).not.toContain(id)
  })

  it('cannot bring back a game the owner hid, and saves no draft for it', async () => {
    const [maker, boss] = [await newDevice(), await newDevice()]
    const id = await makeGame(maker)
    await linkAsOwner(boss)
    const hide = { action: 'hideGame', publicId: id }
    await call(asOwner, '/api/owner', { token: boss.token, body: hide })
    expect((await act(maker, id, { action: 'rename', title: 'Back again' })).status).toBe(403)
    expect((await act(maker, id, { action: 'edit', change: 'come back' })).status).toBe(403)
    expect((await see(id, maker)).status).toBe(404)
  })

  it('is closed to a blocked maker, except for deleting', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await getDb().execute({
      sql: 'UPDATE devices SET blocked_at = 1 WHERE moniker = ?',
      args: [maker.moniker],
    })
    expect((await act(maker, id, { action: 'rename', title: 'Hello' })).body.code).toBe('blocked')
    expect((await act(maker, id, { action: 'edit', change: 'more' })).body.code).toBe('blocked')
    expect((await act(maker, id, { action: 'delete' })).status).toBe(200)
  })

  it('moves with the game when the browser becomes Alameda Landing', async () => {
    const maker = await newDevice()
    const id = await makeGame(maker)
    await editAndPublish(maker, id, 'swipe')
    await linkAsOwner(maker)
    expect((await see(id, maker)).body).toMatchObject({
      creator: 'Alameda Landing',
      maker: { canGoBack: true },
    })
  })
})

async function linkAsOwner({ token }: Person) {
  const secret = randomUUID()
  await getDb().execute({
    sql: 'INSERT INTO owner_links (code_hash, expires_at) VALUES (?, ?)',
    args: [createHash('sha256').update(secret).digest('hex'), Math.floor(Date.now() / 1000) + 600],
  })
  const answer = await call(link, '/api/owner/link', { token, body: { code: secret } })
  expect(answer.status).toBe(200)
}
