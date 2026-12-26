import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { parseEnv } from 'node:util'
import { createServer, type Connect, type Plugin, type ViteDevServer } from 'vite'
import { migrate } from '../db/migrate.mjs'
import { databaseTarget } from '../db/target.mjs'
import vercelConfig from '../vercel.json' with { type: 'json' }

/**
 * Runs the Vercel Functions in api/ inside Vite, so one command serves the whole site (DEC-014).
 * `vite dev` gives hot reload. `vite preview` serves the real build with the real headers.
 */

const ROOT = resolve(import.meta.dirname, '..')
const SERVER_ENV_KEYS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_BASE_URL',
  'GEMINI_API_KEY',
  'GEMINI_BASE_URL',
  'AI_MONTHLY_CAP_USD',
  'FORGE_MODEL',
  'IP_HASH_SALT',
]

/**
 * Server settings come from .env.local only. An AI key that happens to be in the shell
 * belongs to some other tool, so it is cleared rather than spent by accident.
 */
function loadServerEnv(envFile: string): void {
  const path = resolve(ROOT, envFile)
  const values: Record<string, string | undefined> = existsSync(path)
    ? parseEnv(readFileSync(path, 'utf8'))
    : {}
  for (const key of SERVER_ENV_KEYS) {
    if (values[key]) process.env[key] = values[key]
    else delete process.env[key]
  }
}

/** The practice database, unless started with `npm run dev:live` (DEC-042). */
async function openDatabase(envFile: string): Promise<void> {
  const isLive = process.env.VR_LIVE_DATABASE === '1'
  const { url, authToken } = databaseTarget({ isLive, envFile })
  process.env.TURSO_DATABASE_URL = url
  process.env.TURSO_AUTH_TOKEN = authToken ?? ''
  if (isLive) console.warn('\n  Using the LIVE database. What you do here is real.\n')
  // The live database is only changed on purpose, with `npm run db:migrate:live`.
  else await migrate(url)
}

/** Maps a request path to its function file, including [id] and [action] routes, the way Vercel does. */
function functionFile(pathname: string): string | null {
  if (!/^\/api\/[a-z0-9/_-]+$/i.test(pathname) || pathname.includes('/_')) return null
  const exact = `${pathname}.ts`
  if (existsSync(ROOT + exact)) return exact
  const index = `${pathname}/index.ts`
  if (existsSync(ROOT + index)) return index
  const dynamic = ['[id].ts', '[action].ts'].map((name) => pathname.replace(/[^/]+$/, name))
  return dynamic.find((file) => existsSync(ROOT + file)) ?? null
}

function toRequest(req: IncomingMessage): Request {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  return new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as unknown as BodyInit) : undefined,
    duplex: 'half',
  } as RequestInit)
}

async function sendResponse(response: Response, res: ServerResponse): Promise<void> {
  res.statusCode = response.status
  response.headers.forEach((value, name) => {
    if (name !== 'set-cookie') res.setHeader(name, value)
  })
  const cookies = response.headers.getSetCookie()
  if (cookies.length > 0) res.setHeader('set-cookie', cookies)
  if (response.body) {
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>)
      res.write(chunk)
  }
  res.end()
}

/** The rewrites in vercel.json that lead to a file or a function. The last one is for all the rest. */
const REWRITES = vercelConfig.rewrites.slice(0, -1).map(({ source, destination }) => ({
  // ":name" is one part of the path, and ":name(a|b)" is one of those words.
  pattern: new RegExp(
    `^${source.replace(/:(\w+)(?:\(([^)]+)\))?/g, (_, name, words) => `(?<${name}>${words ?? '[^/]+'})`)}/?$`,
  ),
  destination,
}))

function rewrite(url: string, isBuilt: boolean): string {
  const { pathname } = new URL(url, 'http://localhost')
  for (const { pattern, destination } of REWRITES) {
    const parts = pattern.exec(pathname)
    if (!parts) continue
    // Only a build has the saved pages. Without one, every address opens the normal page.
    if (!isBuilt && !destination.startsWith('/api/')) return url
    return destination.replace(/:(\w+)/g, (_, name: string) => parts.groups![name])
  }
  return url
}

type Handler = (request: Request) => Promise<Response>

function apiMiddleware(loader: ViteDevServer, isBuilt: boolean): Connect.NextHandleFunction {
  return (req, res, next) => {
    req.url = rewrite(req.url ?? '/', isBuilt)
    const { pathname } = new URL(req.url, 'http://localhost')
    if (!pathname.startsWith('/api/')) return next()
    const file = functionFile(pathname)
    const run = async () => {
      if (!file) return Response.json({ error: 'Not found' }, { status: 404 })
      const handlers = (await loader.ssrLoadModule(file)) as Record<string, Handler | undefined>
      const handler = handlers[req.method ?? 'GET']
      if (!handler) return Response.json({ error: 'Method not allowed' }, { status: 405 })
      return handler(toRequest(req))
    }
    run()
      .then((response) => sendResponse(response, res))
      .catch(next)
  }
}

/** Applies the headers in vercel.json, so local runs prove the deployed policy. */
function headerMiddleware(isMainPolicyOn: boolean): Connect.NextHandleFunction {
  const [main, forge, video] = vercelConfig.headers
  return (req, res, next) => {
    const url = req.url ?? ''
    const own = url.startsWith('/forge-runtime') ? forge : url.startsWith('/video') ? video : null
    // Hot reload needs inline scripts and a web socket, so the main policy is off in dev only.
    const rule = own ?? (isMainPolicyOn ? main : null)
    // Even in dev, a Forge game must not be able to send its own frame to another site.
    if (!rule) res.setHeader('Content-Security-Policy', "frame-src 'self'")
    for (const { key, value } of rule?.headers ?? []) res.setHeader(key, value)
    next()
  }
}

export function localServer(envFile = '.env.local'): Plugin {
  const prepare = async () => {
    loadServerEnv(envFile)
    await openDatabase(envFile)
  }
  return {
    name: 'local-server',
    async configureServer(server) {
      await prepare()
      server.middlewares.use(headerMiddleware(false))
      server.middlewares.use(apiMiddleware(server, false))
    },
    async configurePreviewServer(server) {
      await prepare()
      const loader = await createServer({
        root: ROOT,
        configFile: false,
        appType: 'custom',
        server: { middlewareMode: true, ws: false, watch: null },
        optimizeDeps: { noDiscovery: true },
      })
      server.httpServer.on('close', () => void loader.close())
      server.middlewares.use(headerMiddleware(true))
      server.middlewares.use(apiMiddleware(loader, true))
    },
  }
}
