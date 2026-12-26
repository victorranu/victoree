// Prints a private link that makes one browser Alameda Landing. It works once, for 10 minutes.
//   npm run owner:link:live    for the real site
//   npm run owner:link         for the practice site, while `npm run dev` is running
import { createHash, randomBytes } from 'node:crypto'
import { createClient } from '@libsql/client'
import { databaseTarget } from '../db/target.mjs'
import { SITE_ORIGIN } from '../shared/previews.ts'

const VALID_MINUTES = 10
const isLive = process.argv.includes('--live')
const { url, authToken } = databaseTarget({ isLive })
const db = createClient({ url, authToken })
const code = randomBytes(24).toString('base64url')
try {
  await db.execute({
    sql: 'INSERT INTO owner_links (code_hash, expires_at) VALUES (?, unixepoch() + ?)',
    args: [createHash('sha256').update(code).digest('hex'), VALID_MINUTES * 60],
  })
} catch (error) {
  if (!/no such table/.test(error.message)) throw error
  console.error(`Update the database first: npm run db:migrate${isLive ? ':live' : ''}`)
  process.exit(1)
} finally {
  db.close()
}
// The code comes after "#", which browsers never send, so it stays out of every log and preview.
console.log(`\n${isLive ? SITE_ORIGIN : 'http://localhost:5173'}/owner/link#${code}\n`)
console.log(`Open it on the device you want to link. It works once, for ${VALID_MINUTES} minutes.`)
console.log('Whoever opens it becomes the owner, so do not share it.')
