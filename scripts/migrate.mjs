import { mkdirSync } from 'node:fs'
import { migrate } from '../db/migrate.mjs'

if (!process.env.TURSO_DATABASE_URL) mkdirSync('.data', { recursive: true })
const url = process.env.TURSO_DATABASE_URL || 'file:.data/local.db'
const applied = await migrate(url, process.env.TURSO_AUTH_TOKEN || undefined)
console.log(applied.length > 0 ? `Applied: ${applied.join(', ')}` : 'Database is up to date.')
