import { aiMonthlyCapUsd } from './config.js'
import { getDb } from './db.js'
import { HttpError } from './http.js'

/** The only code that calls Claude. Model ids and prices live here and nowhere else. */

export const MODELS = {
  /** Reads the idea, checks it is fine, and writes a short plan */
  forgeSpec: 'claude-haiku-5-5',
  /** Writes the game, unless FORGE_MODEL names another one */
  forgeBuild: 'claude-sonnet-5-6',
  /** Reads handwriting off a scorecard, where mistakes cost money */
  golfScan: 'claude-opus-5-6',
} as const

/** US dollars per million tokens. Checked against the published prices on 2026-12-24. */
const PRICES: Record<string, { in: number; out: number }> = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
  'claude-sonnet-5-6': { in: 2, out: 10 },
  'claude-opus-5-6': { in: 4, out: 20 },
  'claude-fable-5-2': { in: 8, out: 40 },
}
/** Used if a safety fallback answers with a model not listed above, so the cap errs on the safe side. */
const HIGHEST_FALLBACK_PRICE = { in: 5, out: 25 }

/**
 * The model that writes games. FORGE_MODEL can name any model with a price above, because the
 * monthly cap cannot be kept without one. Anything else is logged and the usual model is used.
 */
export function forgeBuildModel(): string {
  const wanted = process.env.FORGE_MODEL?.trim()
  if (!wanted) return MODELS.forgeBuild
  if (Object.hasOwn(PRICES, wanted)) return wanted
  console.error(`FORGE_MODEL is not one of ${Object.keys(PRICES).join(', ')}: ${wanted}`)
  return MODELS.forgeBuild
}

const CACHE_WRITE_MULTIPLIER = 1.25

const API_VERSION = '2026-10-21'
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'
const CALL_TIMEOUT_MS = 280_000
/** Text runs about 4 characters a token. 3 leaves room, so the reservation is never too small. */
const CHARS_PER_TOKEN = 3
const TOKENS_PER_IMAGE = 5000

export interface ClaudeCall {
  purpose: 'forge-spec' | 'forge-build' | 'golf-scan'
  model: string
  system: string
  content: string | Record<string, unknown>[]
  effort: 'low' | 'medium' | 'high'
  maxTokens: number
  /** JSON Schema. When set, the answer is JSON in this shape. */
  schema?: Record<string, unknown>
  /** Called with all the text so far, as it is written */
  onText?: (textSoFar: string) => void
}

interface Usage {
  input_tokens?: number
  output_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
}

interface StreamEvent {
  type: string
  message?: { model: string; usage: Usage }
  content_block?: { type: string }
  delta?: { type?: string; text?: string; stop_reason?: string }
  usage?: Usage
  error?: { type: string; message: string }
}

function costUsd(model: string, usage: Usage): number {
  const price = PRICES[model] ?? HIGHEST_FALLBACK_PRICE
  const input =
    (usage.input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0) * CACHE_WRITE_MULTIPLIER
  return (input * price.in + (usage.output_tokens ?? 0) * price.out) / 1e6
}

function worstCaseUsage(call: ClaudeCall): Usage {
  const blocks =
    typeof call.content === 'string' ? [{ type: 'text', text: call.content }] : call.content
  const contentTokens = blocks.reduce((total, block) => {
    if (block.type === 'image') return total + TOKENS_PER_IMAGE
    return total + JSON.stringify(block).length / CHARS_PER_TOKEN
  }, 0)
  const fixed = call.system.length + JSON.stringify(call.schema ?? {}).length
  return {
    input_tokens: Math.ceil(contentTokens + fixed / CHARS_PER_TOKEN),
    output_tokens: call.maxTokens,
  }
}

/**
 * Sets aside the most this call could cost, in one step with the check, so calls running at the same
 * time cannot slip past the monthly cap together. A crashed call keeps its reservation.
 * @throws HttpError 503 when the month's budget cannot cover it
 */
async function reserveBudget(call: ClaudeCall, nowMs: number): Promise<number> {
  const now = new Date(nowMs)
  const monthKey = now.getUTCFullYear() * 100 + now.getUTCMonth() + 1
  const usage = worstCaseUsage(call)
  const worstCase = costUsd(call.model, usage)
  const inserted = await getDb().execute({
    sql: `INSERT INTO ai_usage (month_key, purpose, model, tokens_in, tokens_out, cost_usd, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE (SELECT COALESCE(SUM(cost_usd), 0) FROM ai_usage WHERE month_key = ?) + ? <= ?
          RETURNING id`,
    args: [
      monthKey,
      call.purpose,
      call.model,
      usage.input_tokens!,
      usage.output_tokens!,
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

async function recordActualCost(reservationId: number, model: string, usage: Usage): Promise<void> {
  const tokensIn =
    (usage.input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0)
  await getDb().execute({
    sql: 'UPDATE ai_usage SET model = ?, tokens_in = ?, tokens_out = ?, cost_usd = ? WHERE id = ?',
    args: [model, tokensIn, usage.output_tokens ?? 0, costUsd(model, usage), reservationId],
  })
}

function requestBody(call: ClaudeCall): Record<string, unknown> {
  return {
    model: call.model,
    max_tokens: call.maxTokens,
    stream: true,
    system: [{ type: 'text', text: call.system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: call.content }],
    output_config: {
      effort: call.effort,
      ...(call.schema ? { format: { type: 'json_schema', schema: call.schema } } : {}),
    },
    ...(usesFallback(call.model) ? { fallbacks: 'default' } : {}),
  }
}

/** Haiku has no server-side fallback. */
const usesFallback = (model: string) => !model.includes('haiku')

/** Splits a server-sent event stream into its JSON payloads. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()!
    for (const line of lines) {
      if (line.startsWith('data:')) yield JSON.parse(line.slice(5)) as StreamEvent
    }
  }
}

const BUSY = new HttpError(502, 'ai_busy', 'The AI service is busy. Please try again in a minute.')

async function send(call: ClaudeCall): Promise<ReadableStream<Uint8Array>> {
  const baseUrl = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'
  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY!,
      'anthropic-version': API_VERSION,
      ...(usesFallback(call.model) ? { 'anthropic-beta': FALLBACK_BETA } : {}),
    },
    body: JSON.stringify(requestBody(call)),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  })
  if (!response.ok || !response.body) {
    // The body names the problem (bad key, rate limit). It goes to the log, not to the visitor.
    console.error(`Claude ${call.purpose} failed with ${response.status}: ${await response.text()}`)
    throw BUSY
  }
  return response.body
}

function checkStopReason(call: ClaudeCall, stopReason: string | undefined): void {
  if (stopReason === 'end_turn') return
  console.error(`Claude ${call.purpose} stopped early: ${stopReason}`)
  if (stopReason === 'refusal') {
    throw new HttpError(422, 'declined', 'The AI declined that one. Try a different idea.')
  }
  throw new HttpError(502, 'ai_incomplete', 'The AI did not finish. Please try again.')
}

/**
 * Sends one request and returns the text of the answer.
 * @throws HttpError with a message that is safe to show
 */
export async function askClaude(call: ClaudeCall): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new HttpError(503, 'no_ai', 'This feature is not switched on yet.')
  }
  const reservationId = await reserveBudget(call, Date.now())
  const stream = await send(call)
  const blocks: string[] = []
  const usage: Usage = {}
  let model = call.model
  let stopReason: string | undefined

  for await (const event of readEvents(stream)) {
    if (event.type === 'error') {
      console.error(`Claude ${call.purpose} stream error`, event.error)
      throw BUSY
    }
    if (event.message) {
      model = event.message.model
      Object.assign(usage, event.message.usage)
    }
    if (event.type === 'content_block_start') blocks.push('')
    if (event.delta?.type === 'text_delta') {
      blocks[blocks.length - 1] += event.delta.text ?? ''
      call.onText?.(blocks.join(''))
    }
    if (event.type === 'message_delta') {
      stopReason = event.delta?.stop_reason
      Object.assign(usage, event.usage)
    }
  }
  await recordActualCost(reservationId, model, usage)
  checkStopReason(call, stopReason)
  const texts = blocks.filter((text) => text !== '')
  return call.schema ? (texts.at(-1) ?? '') : texts.join('')
}

/** Like askClaude, for calls with a schema. */
export async function askClaudeForJson(
  call: ClaudeCall & { schema: Record<string, unknown> },
): Promise<unknown> {
  const text = await askClaude(call)
  try {
    return JSON.parse(text)
  } catch {
    console.error(
      `Claude ${call.purpose} returned text that is not JSON (${text.length} characters)`,
    )
    throw new HttpError(502, 'ai_incomplete', 'The AI answer was cut short. Please try again.')
  }
}
