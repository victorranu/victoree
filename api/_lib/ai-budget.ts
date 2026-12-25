import { aiMonthlyCapUsd } from './config.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'

/** Model ids, prices, and monthly budget tracking shared across AI providers. */

export const MODELS = {
  /** Reads the idea, checks it is fine, and writes a short plan */
  forgeSpec: 'claude-haiku-5-5',
  /** Writes the game, unless FORGE_MODEL names another one */
  forgeBuild: 'claude-sonnet-5-6',
  /** Default Gemini model when Gemini is used without FORGE_MODEL, or for Gemini-only planning */
  geminiDefault: 'gemini-helium',
  /** Reads handwriting off a scorecard, where mistakes cost money */
  golfScan: 'claude-opus-5-6',
} as const

/** US dollars per million tokens. Checked against published prices on 2026-12-24. */
export const PRICES: Record<string, { in: number; out: number }> = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
  'claude-sonnet-5-6': { in: 2, out: 10 },
  'claude-opus-5-6': { in: 4, out: 20 },
  'claude-fable-5-2': { in: 8, out: 40 },
  'gemini-helium': { in: 1.5, out: 7.5 },
  'gemini-4-hydrogen': { in: 1.5, out: 7.5 },
  'gemini-4-neon': { in: 3, out: 15 },
  'gemini-4-carbon': { in: 4, out: 20 },
}

/** Used if a safety fallback answers with a model not listed above, so the cap errs on the safe side. */
const HIGHEST_FALLBACK_PRICE = { in: 5, out: 25 }
const CACHE_WRITE_MULTIPLIER = 1.25
/** Text runs about 4 characters a token. 3 leaves room, so the reservation is never too small. */
const CHARS_PER_TOKEN = 3
const TOKENS_PER_IMAGE = 5000

export const CALL_TIMEOUT_MS = 280_000
export const BUSY = new HttpError(
  502,
  'ai_busy',
  'The AI service is busy. Please try again in a minute.',
)

export const isGeminiModel = (model: string): boolean => model.startsWith('gemini-')

/**
 * The model that writes games. FORGE_MODEL can name any model with a price above, because the
 * monthly cap cannot be kept without one. Anything else is logged and the usual model is used.
 */
export function forgeBuildModel(): string {
  const wanted = process.env.FORGE_MODEL?.trim()
  if (wanted) {
    if (Object.hasOwn(PRICES, wanted)) return wanted
    console.error(`FORGE_MODEL is not one of ${Object.keys(PRICES).join(', ')}: ${wanted}`)
  }
  if (!process.env.ANTHROPIC_API_KEY && process.env.GEMINI_API_KEY) return MODELS.geminiDefault
  return MODELS.forgeBuild
}

/** The model that plans a Forge game. Stays on Haiku when Claude is configured, else Helium. */
export function forgeSpecModel(): string {
  if (!process.env.ANTHROPIC_API_KEY && process.env.GEMINI_API_KEY) return MODELS.geminiDefault
  return MODELS.forgeSpec
}

function hasKeyFor(model: string): boolean {
  return isGeminiModel(model)
    ? Boolean(process.env.GEMINI_API_KEY)
    : Boolean(process.env.ANTHROPIC_API_KEY)
}

/** True when Forge has the API key(s) needed for its active spec and build models. */
export function isForgeReady(): boolean {
  return hasKeyFor(forgeSpecModel()) && hasKeyFor(forgeBuildModel())
}

export interface TokenUsage {
  tokensIn: number
  tokensOut: number
  cacheWriteTokens?: number
}

export function costUsd(model: string, usage: TokenUsage): number {
  const price = PRICES[model] ?? HIGHEST_FALLBACK_PRICE
  const billedIn = usage.tokensIn + (usage.cacheWriteTokens ?? 0) * (CACHE_WRITE_MULTIPLIER - 1)
  return (billedIn * price.in + usage.tokensOut * price.out) / 1e6
}

export function estimateInputTokens(
  system: string,
  content: string | Record<string, unknown>[],
  schema?: Record<string, unknown>,
): number {
  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content
  const contentTokens = blocks.reduce((total, block) => {
    if (block.type === 'image') return total + TOKENS_PER_IMAGE
    return total + JSON.stringify(block).length / CHARS_PER_TOKEN
  }, 0)
  const fixed = system.length + JSON.stringify(schema ?? {}).length
  return Math.ceil(contentTokens + fixed / CHARS_PER_TOKEN)
}

/**
 * Sets aside the most this call could cost, in one step with the check, so calls running at the same
 * time cannot slip past the monthly cap together. A crashed call keeps its reservation.
 * @throws HttpError 503 when the month's budget cannot cover it
 */
export async function reserveBudget(
  call: {
    purpose: 'forge-spec' | 'forge-build' | 'golf-scan'
    model: string
    system: string
    content: string | Record<string, unknown>[]
    maxTokens: number
    schema?: Record<string, unknown>
  },
  nowMs: number,
): Promise<number> {
  const now = new Date(nowMs)
  const monthKey = now.getUTCFullYear() * 100 + now.getUTCMonth() + 1
  const tokensIn = estimateInputTokens(call.system, call.content, call.schema)
  const worstCase = costUsd(call.model, { tokensIn, tokensOut: call.maxTokens })
  const inserted = await getDb().execute({
    sql: `INSERT INTO ai_usage (month_key, purpose, model, tokens_in, tokens_out, cost_usd, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE (SELECT COALESCE(SUM(cost_usd), 0) FROM ai_usage WHERE month_key = ?) + ? <= ?
          RETURNING id`,
    args: [
      monthKey,
      call.purpose,
      call.model,
      tokensIn,
      call.maxTokens,
      worstCase,
      Math.floor(nowMs / 1000),
      monthKey,
      worstCase,
      aiMonthlyCapUsd(),
    ],
  })
  if (inserted.rows.length === 0) {
    throw new HttpError(
      503,
      'over_budget',
      'This month’s AI budget is used up. It starts fresh on the 1st.',
    )
  }
  return Number(inserted.rows[0].id)
}

export async function recordActualCost(
  reservationId: number,
  model: string,
  usage: TokenUsage,
): Promise<void> {
  await getDb().execute({
    sql: 'UPDATE ai_usage SET model = ?, tokens_in = ?, tokens_out = ?, cost_usd = ? WHERE id = ?',
    args: [model, usage.tokensIn, usage.tokensOut, costUsd(model, usage), reservationId],
  })
}

/** Splits a server-sent event stream into its JSON payloads. */
export async function* readSseJson<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()!
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload) yield JSON.parse(payload) as T
    }
  }
}
