import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, vi } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { POST as visit } from '../api/visit.js'
import { migrate } from '../db/migrate.mjs'

type Handler = (request: Request) => Promise<Response>

/** Gives a test file its own empty database, built by the real migrations. */
export function useTestDatabase(): void {
  let folder = ''
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'vr-test-'))
    vi.stubEnv('TURSO_DATABASE_URL', `file:${join(folder, 'test.db')}`)
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    vi.stubEnv('GEMINI_API_KEY', '')
    vi.stubEnv('FORGE_MODEL', '')
    await migrate(process.env.TURSO_DATABASE_URL!)
  })
  afterAll(() => {
    getDb().close()
    vi.unstubAllEnvs()
    vi.useRealTimers()
    rmSync(folder, { recursive: true, force: true })
  })
}

/** Freezes only the clock, so network and database calls keep working. */
export function setClock(iso: string | number): void {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) })
}
export const advanceClock = (ms: number) => vi.setSystemTime(Date.now() + ms)

export async function call(
  handler: Handler,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ status: number; body: any; headers: Headers }> {
  const headers = new Headers(options.headers)
  if (options.token) headers.set('cookie', `vr_dt=${options.token}`)
  const hasBody = options.body !== undefined
  if (hasBody) headers.set('content-type', 'application/json')
  const response = await handler(
    new Request(`http://localhost${path}`, {
      method: hasBody ? 'POST' : 'GET',
      headers,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    }),
  )
  const text = await response.text()
  const isLines = response.headers.get('content-type') === 'application/x-ndjson'
  const body = isLines
    ? text
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : JSON.parse(text)
  return { status: response.status, body, headers: response.headers }
}

export async function newDevice(ip = '10.0.0.1'): Promise<{ token: string; moniker: string }> {
  const { body } = await call(visit, '/api/visit', {
    body: { path: '/' },
    headers: { 'x-forwarded-for': ip },
  })
  return body
}
