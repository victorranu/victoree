import {
  BUSY,
  CALL_TIMEOUT_MS,
  forgeBuildModel,
  MODELS,
  readSseJson,
  recordActualCost,
  reserveBudget,
} from './ai-budget.js'
import { HttpError } from './http.js'

/** The only code that calls Claude. Model ids and prices live in ai-budget.ts. */

export { forgeBuildModel, MODELS }

const API_VERSION = '2026-10-21'
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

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

  for await (const event of readSseJson<StreamEvent>(stream)) {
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
  const tokensIn =
    (usage.input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0)
  await recordActualCost(reservationId, model, {
    tokensIn,
    tokensOut: usage.output_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  })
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
