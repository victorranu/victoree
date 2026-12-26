import { globSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GET, POST } from '../api/arcade/[action].js'
import { call, useTestDatabase } from './api-helpers.js'

useTestDatabase()

describe('what Vercel will accept', () => {
  it('has at most 12 functions, the most the free plan deploys', () => {
    const files = globSync('api/**/*.ts').filter((file) => !file.includes('_lib'))
    expect(files.length, files.join('\n')).toBeLessThanOrEqual(12)
  })
})

describe('/api/arcade/<name>', () => {
  it('reaches each address, and only those', async () => {
    const statuses = async (handler: typeof GET, names: string[], body?: unknown) =>
      Promise.all(
        names.map(async (name) => (await call(handler, `/api/arcade/${name}`, { body })).status),
      )
    expect(
      await statuses(GET, ['summary', 'social?game=heat-sink', 'comments?game=heat-sink']),
    ).toEqual([200, 200, 200])
    expect(await statuses(GET, ['like', 'plays', 'scores', 'comment-action'])).toEqual([
      405, 405, 405, 405,
    ])
    expect(await statuses(POST, ['summary', 'nothing', 'constructor'], {})).toEqual([405, 404, 404])
  })
})
