import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sleep } from './browser.mjs'

const ROOT = resolve(import.meta.dirname, '../..')

/** Serves the last build with its own database. Stop it with process.kill(-site.pid). */
export async function startSite({ work, port, claudeUrl = 'http://127.0.0.1:9' }) {
  const origin = `http://localhost:${port}`
  const envFile = `${work}/env`
  writeFileSync(
    envFile,
    [
      `TURSO_DATABASE_URL=file:${work}/showcase.db`,
      `ANTHROPIC_BASE_URL=${claudeUrl}`,
      'ANTHROPIC_API_KEY=not-a-real-key',
      'IP_HASH_SALT=showcase',
    ].join('\n'),
  )
  const site = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    env: { ...process.env, VR_ENV_FILE: envFile },
    stdio: ['ignore', 'ignore', 'inherit'],
    detached: true,
  })
  for (let tries = 0; tries < 150; tries += 1) {
    if (site.exitCode !== null) throw new Error('The site did not start')
    if (
      await fetch(origin).then(
        (r) => r.ok,
        () => false,
      )
    )
      return site
    await sleep(100)
  }
  throw new Error('The site took too long to start')
}
