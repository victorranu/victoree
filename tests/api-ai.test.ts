import { createContext, Script } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { DEMO_CODE } from '../api/_lib/forge-demo.js'
import { EXAMPLE_CODE } from '../api/_lib/forge-example.js'
import { GET as leaderboard } from '../api/arcade/leaderboard.js'
import { POST as startPlay } from '../api/arcade/plays.js'
import { POST as submit } from '../api/arcade/scores.js'
import { GET as getGame } from '../api/forge/[id].js'
import { GET as recent, POST as forge } from '../api/forge/index.js'
import { POST as scan } from '../api/golf/scan.js'
import { startFakeClaude, type FakeAnswer } from '../scripts/fake-claude.mjs'
import { startFakeGemini, type FakeGeminiAnswer } from '../scripts/fake-gemini.mjs'
import { codeProblems } from '../shared/forge.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()

const PLAN = {
  title: 'Cell Stacker',
  instructions: 'Tap to drop the cell.',
  verb: 'tap',
  ending: 'failure',
  scoreLabel: 'Stacked',
  scoreUnit: 'cells',
  direction: 'desc',
  design: 'Cells slide. Tap to drop.',
}
const planAnswer = { text: JSON.stringify({ isAllowed: true, reason: '', plan: PLAN }) }
const codeAnswer = {
  text: '```js\nfunction createGame(wc) { return { update() { wc.gameOver(1) }, draw() {} } }\n```',
}
const prompt = 'Stack battery cells as high as you can'

let answers: FakeAnswer[]
let fake: Awaited<ReturnType<typeof startFakeClaude>>
let geminiAnswers: FakeGeminiAnswer[]
let fakeGemini: Awaited<ReturnType<typeof startFakeGemini>>
beforeEach(async () => {
  setClock('2026-12-22T20:00:00Z')
  answers = []
  geminiAnswers = []
  fake = await startFakeClaude(() => answers.shift() ?? { text: '', status: 500 })
  fakeGemini = await startFakeGemini(() => geminiAnswers.shift() ?? { text: '', status: 500 })
  vi.stubEnv('ANTHROPIC_BASE_URL', fake.url)
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
  vi.stubEnv('GEMINI_BASE_URL', fakeGemini.url)
  vi.stubEnv('GEMINI_API_KEY', '')
  vi.stubEnv('FORGE_MODEL', '')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await getDb().execute('DELETE FROM ai_usage')
  await getDb().execute('DELETE FROM rate_limits')
})
afterEach(async () => {
  await Promise.all([fake.close(), fakeGemini.close()])
  vi.restoreAllMocks()
})

const build = async (token: string, text = prompt) =>
  call(forge, '/api/forge', { token, body: { prompt: text } })

describe('Forge', () => {
  it('turns an idea into a saved, playable game with its own board', async () => {
    answers = [planAnswer, codeAnswer]
    const { token, moniker } = await newDevice()
    const { body: events } = await build(token)
    expect(
      events
        .filter((e: { type: string }) => e.type === 'stage')
        .map((e: { stage: string }) => e.stage),
    ).toEqual(['read', 'build', 'check'])
    const { publicId } = events.at(-1)
    const { body: game } = await call(getGame, `/api/forge/${publicId}`)
    expect(game).toMatchObject({ title: 'Cell Stacker', creator: moniker, spec: PLAN })
    expect(game.code).toMatch(/^function createGame/)

    // Not listed until someone finishes a run, so broken games stay out of sight.
    const listed = async () => (await call(recent, '/api/forge', { token })).body
    expect((await listed()).recent.map((g: { title: string }) => g.title)).toEqual(['Lemon Drop'])
    const gameId = `forge:${publicId}`
    const { body: ticket } = await call(startPlay, '/api/arcade/plays', { token, body: { gameId } })
    advanceClock(5000)
    await call(submit, '/api/arcade/scores', {
      token,
      body: { ...ticket, result: { score: 7, durationMs: 4000 } },
    })
    expect(
      (await call(leaderboard, `/api/arcade/leaderboard?game=${gameId}&scope=week`)).body.rows,
    ).toMatchObject([{ score: 7 }])
    expect(await listed()).toMatchObject({
      left: 2,
      recent: [{ title: 'Cell Stacker', creator: moniker }, { title: 'Lemon Drop' }],
    })
  })

  it('sends the request shape the API expects', async () => {
    answers = [planAnswer, codeAnswer]
    await build((await newDevice()).token)
    const [plan, code] = fake.requests
    expect(plan).toMatchObject({
      model: 'claude-haiku-5-5',
      stream: true,
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    })
    expect(plan.fallbacks).toBeUndefined()
    expect(code).toMatchObject({
      model: 'claude-sonnet-5-6',
      fallbacks: 'default',
      output_config: { effort: 'medium' },
    })
    expect(code.headers).toMatchObject({
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    })
  })

  it.each([
    ['claude-opus-5-6', 'claude-opus-5-6'],
    ['', 'claude-sonnet-5-6'],
    ['a-model-with-no-known-price', 'claude-sonnet-5-6'],
  ])('FORGE_MODEL %j writes the game with %s', async (setting, model) => {
    vi.stubEnv('FORGE_MODEL', setting)
    answers = [planAnswer, codeAnswer]
    const { token } = await newDevice()
    const { body: events } = await build(token)
    expect(fake.requests.map((request) => request.model)).toEqual(['claude-haiku-5-5', model])
    const saved = await getDb().execute({
      sql: 'SELECT model FROM forge_games WHERE public_id = ?',
      args: [events.at(-1).publicId],
    })
    expect(saved.rows[0].model).toBe(model)
  })

  it('repairs a bad build once, then says so honestly', async () => {
    const bad = { text: '```js\nfunction createGame(wc) { fetch("/x"); wc.gameOver(1) }\n```' }
    answers = [planAnswer, bad, codeAnswer]
    const { token } = await newDevice()
    expect((await build(token)).body.at(-1).type).toBe('done')
    expect(fake.requests[2].messages[0].content).toMatch(/uses "fetch"/)
    answers = [planAnswer, bad, { text: '```js\nfunction createGame( { gameOver(\n```' }]
    expect((await build(token)).body.at(-1)).toMatchObject({
      type: 'failed',
      message: expect.stringMatching(/did not pass/),
    })
  })

  it('passes on a polite no, a refusal, a busy service and a cut-off answer', async () => {
    const { token } = await newDevice()
    const outcomes: [FakeAnswer, RegExp][] = [
      [
        {
          text: JSON.stringify({ isAllowed: false, reason: 'Let’s keep it friendly.', plan: null }),
        },
        /friendly/,
      ],
      [{ text: '', stopReason: 'refusal' }, /declined/],
      [{ text: '', status: 529 }, /busy/],
    ]
    for (const [answer, message] of outcomes) {
      answers = [answer]
      expect((await build(token)).body.at(-1)).toMatchObject({
        type: 'failed',
        message: expect.stringMatching(message),
      })
    }
    answers = [{ text: '{"isAllowed"', stopReason: 'schema_enforcement_failed' }]
    const other = await newDevice()
    expect((await build(other.token)).body.at(-1).message).toMatch(/did not finish/)
  })

  it('stops at three a day, and at the monthly spending cap before calling anything', async () => {
    const { token } = await newDevice()
    for (let i = 0; i < 3; i += 1) {
      answers = [planAnswer, codeAnswer]
      expect((await build(token)).status).toBe(200)
    }
    expect((await build(token)).status).toBe(429)
    const { rows } = await getDb().execute('SELECT SUM(cost_usd) AS spent FROM ai_usage')
    // 3 x (1000 in + 2000 out) on Haiku and on Sonnet
    expect(Number(rows[0].spent)).toBeCloseTo(3 * (0.0011 + 0.022), 6)

    vi.stubEnv('AI_MONTHLY_CAP_USD', '0.07')
    const calls = fake.requests.length
    answers = [planAnswer, codeAnswer]
    expect((await build((await newDevice()).token)).body.at(-1).message).toMatch(
      /budget is used up/,
    )
    expect(fake.requests.length - calls).toBeLessThanOrEqual(1) // the cheap plan may fit, the build may not
    vi.stubEnv('AI_MONTHLY_CAP_USD', '')
  })

  it('explains itself when no key is set', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    expect(await build((await newDevice()).token)).toMatchObject({
      status: 503,
      body: { code: 'no_ai' },
    })
  })

  it.each([
    ['example', EXAMPLE_CODE],
    ['demo', DEMO_CODE],
  ])('ships an %s game that passes its own checks and really ends', (_, code) => {
    expect(codeProblems(code)).toEqual([])
    let final: number | null = null
    const context = createContext({
      wc: { size: 600, random: () => 0.5, gameOver: (score: number) => (final ??= score) },
    })
    const game = new Script(`${code};createGame(wc)`).runInContext(context)
    game.update(1)
    expect(final).toBeNull() // waits for the first tap
    game.down(100, 100)
    let seconds = 0
    for (; seconds < 60 && final === null; seconds += 1 / 60) game.update(1 / 60)
    expect(final).not.toBeNull()
    expect(seconds).toBeGreaterThan(3)
  })

  it('counts a caught lemon', () => {
    let final: number | null = null
    const context = createContext({
      wc: { size: 600, random: () => 0.5, gameOver: (score: number) => (final ??= score) },
    })
    const game = new Script(`${DEMO_CODE};createGame(wc)`).runInContext(context)
    game.down(300, 500) // every lemon falls in the middle, right into the bucket
    for (let i = 0; i < 600; i += 1) game.update(1 / 60)
    expect(final).toBeNull()
    game.move(0)
    for (let i = 0; i < 600; i += 1) game.update(1 / 60)
    expect(final).toBeGreaterThan(5)
  })
})

describe('Forge with Gemini', () => {
  it.each([
    ['gemini-helium', 0.0165],
    ['gemini-4-carbon', 0.044],
  ])(
    'benchmarks %s alongside Claude planning and records cost including thinking tokens',
    async (model, expectedBuildCost) => {
      vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
      vi.stubEnv('FORGE_MODEL', model)
      answers = [planAnswer]
      geminiAnswers = [codeAnswer]
      const { token } = await newDevice()
      const { body: events } = await build(token)
      expect(events.at(-1).type).toBe('done')
      expect(fake.requests.map((r) => r.model)).toEqual(['claude-haiku-5-5'])
      expect(fakeGemini.requests).toHaveLength(1)
      expect(fakeGemini.requests[0]).toMatchObject({
        model,
        headers: { 'x-goog-api-key': 'test-gemini-key' },
        generationConfig: {
          maxOutputTokens: 24_000,
          thinkingConfig: { thinkingLevel: 'MEDIUM' },
        },
      })
      const saved = await getDb().execute({
        sql: 'SELECT model, code FROM forge_games WHERE public_id = ?',
        args: [events.at(-1).publicId],
      })
      expect(saved.rows[0].model).toBe(model)
      // Thought parts from the stream must not leak into the saved game code.
      expect(String(saved.rows[0].code)).toMatch(/^function createGame/)

      const usage = await getDb().execute({
        sql: 'SELECT tokens_in, tokens_out, cost_usd FROM ai_usage WHERE model = ?',
        args: [model],
      })
      expect(usage.rows[0]).toMatchObject({ tokens_in: 1000, tokens_out: 2000 })
      expect(Number(usage.rows[0].cost_usd)).toBeCloseTo(expectedBuildCost, 6)
    },
  )

  it('runs end-to-end with only GEMINI_API_KEY set', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
    vi.stubEnv('FORGE_MODEL', 'gemini-4-carbon')
    geminiAnswers = [planAnswer, codeAnswer]
    const { token } = await newDevice()
    const { body: events } = await build(token)
    expect(events.at(-1).type).toBe('done')
    expect(fake.requests).toHaveLength(0)
    expect(fakeGemini.requests.map((r) => r.model)).toEqual(['gemini-helium', 'gemini-4-carbon'])
    expect(fakeGemini.requests[0].generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: 'LOW' },
    })
    expect(fakeGemini.requests[0].generationConfig.responseJsonSchema).toBeDefined()
  })

  it('defaults to gemini-helium when only GEMINI_API_KEY is set and FORGE_MODEL is empty', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
    geminiAnswers = [planAnswer, codeAnswer]
    const { token } = await newDevice()
    const { body: events } = await build(token)
    expect(events.at(-1).type).toBe('done')
    expect(fakeGemini.requests.map((r) => r.model)).toEqual(['gemini-helium', 'gemini-helium'])
  })

  it('requires GEMINI_API_KEY when FORGE_MODEL picks a Gemini model', async () => {
    vi.stubEnv('FORGE_MODEL', 'gemini-helium')
    expect(await build((await newDevice()).token)).toMatchObject({
      status: 503,
      body: { code: 'no_ai' },
    })
  })

  it('handles Gemini safety blocks, busy responses, and cut-off answers', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
    const { token } = await newDevice()
    const outcomes: [FakeGeminiAnswer, RegExp][] = [
      [{ text: '', blockReason: 'SAFETY' }, /declined/],
      [{ text: '', finishReason: 'SAFETY' }, /declined/],
      [{ text: '', status: 503 }, /busy/],
    ]
    for (const [answer, message] of outcomes) {
      geminiAnswers = [answer]
      expect((await build(token)).body.at(-1)).toMatchObject({
        type: 'failed',
        message: expect.stringMatching(message),
      })
    }
    geminiAnswers = [{ text: '{"isAllowed"', finishReason: 'MAX_TOKENS' }]
    expect((await build((await newDevice()).token)).body.at(-1).message).toMatch(/did not finish/)
  })
})

describe('scorecard scan', () => {
  const cell = { hole: 1, value: 4, confidence: 'high' }
  const body = { imageBase64: '/9j/AAAA', playerNames: ['Victor'] }

  it('returns a checked card and keeps no photo', async () => {
    answers = [
      {
        text: JSON.stringify({
          pars: [cell],
          players: [
            { name: 'Vic', strokes: [{ ...cell, value: 77 }], wolfPoints: [], skinHoles: [] },
          ],
        }),
      },
    ]
    const { token } = await newDevice()
    const { status, body: card } = await call(scan, '/api/golf/scan', { token, body })
    expect(status).toBe(200)
    expect(card.players[0].strokes[0]).toEqual({ hole: 1, value: null, confidence: 'low' })
    expect(fake.requests[0]).toMatchObject({
      model: 'claude-opus-5-6',
      messages: [{ content: [{ type: 'image' }, { type: 'text' }] }],
    })
    const { rows } = await getDb().execute("SELECT name FROM sqlite_master WHERE type = 'table'")
    for (const { name } of rows) {
      const { rows: content } = await getDb().execute(`SELECT * FROM "${String(name)}"`)
      expect(JSON.stringify(content)).not.toContain('/9j/AAAA')
    }
  })

  it('says when there is no card, when it is not a photo, and when there is no key', async () => {
    const { token } = await newDevice()
    answers = [{ text: '{"pars":[],"players":[]}' }]
    expect((await call(scan, '/api/golf/scan', { token, body })).body.code).toBe('no_card')
    expect(
      (await call(scan, '/api/golf/scan', { token, body: { imageBase64: 'PHN2Zz4=' } })).body.code,
    ).toBe('bad_image')
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    expect((await call(scan, '/api/golf/scan', { token, body })).body.code).toBe('no_ai')
  })
})
