import { createClient, type Client } from '@libsql/client'

let client: { url: string; db: Client } | null = null

/** The one database connection. Locally a file, in production Turso (DEC-012). */
export function getDb(): Client {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is not set. See .env.example.')
  if (client?.url !== url) {
    client = {
      url,
      db: createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined }),
    }
  }
  return client.db
}
