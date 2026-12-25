import { BUSY, CALL_TIMEOUT_MS, readSseJson, recordActualCost, reserveBudget } from './ai-budget.js'
import { HttpError } from './http.js'

/** The only code that calls Gemini. Model ids and prices live in ai-budget.ts. */

export interface GeminiCall {
  purpose: 'forge-spec' | 'forge-build'
  model: string
  system: string
  content: string
  effort: 'low' | 'medium' | 'high'
  maxTokens: number
  /** JSON Schema. When set, the answer is JSON in this shape. */
  schema?: Record<string, unknown>
  /** Called with all the text so far, as it is written */
  onText?: (textSoFar: string) => void
}

interface GeminiUsage {
  promptTokenCount?: number
  candidatesTokenCount?: number
  thoughtsTokenCount?: number
}

interface GeminiChunk {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] }
    finishReason?: string
  }[]
  usageMetadata?: GeminiUsage
  promptFeedback?: { blockReason?: string }
  error?: { code?: number; message?: string }
}

const REFUSAL_REASONS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'])

function requestBody(call: GeminiCall): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: call.system }] },
    contents: [{ role: 'user', parts: [{ text: call.content }] }],
    generationConfig: {
      maxOutputTokens: call.maxTokens,
      thinkingConfig: { thinkingLevel: call.effort.toUpperCase() },
      ...(call.schema
        ? { responseMimeType: 'application/json', responseJsonSchema: call.schema }
        : {}),
    },
  }
}

async function send(call: GeminiCall): Promise<ReadableStream<Uint8Array>> {
  const baseUrl = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com'
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(call.model)}:streamGenerateContent?alt=sse`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
    body: JSON.stringify(requestBody(call)),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  })
  if (!response.ok || !response.body) {
    // The body names the problem (bad key, rate limit). It goes to the log, not to the visitor.
    console.error(`Gemini ${call.purpose} failed with ${response.status}: ${await response.text()}`)
    throw BUSY
  }
  return response.body
}

function checkStopReason(
  call: GeminiCall,
  finishReason: string | undefined,
  blockReason: string | undefined,
): void {
  if (blockReason || (finishReason && REFUSAL_REASONS.has(finishReason))) {
    console.error(`Gemini ${call.purpose} declined: ${blockReason ?? finishReason}`)
    throw new HttpError(422, 'declined', 'The AI declined that one. Try a different idea.')
  }
  if (finishReason === 'STOP') return
  console.error(`Gemini ${call.purpose} stopped early: ${finishReason}`)
  throw new HttpError(502, 'ai_incomplete', 'The AI did not finish. Please try again.')
}

/**
 * Sends one request to Gemini and returns the text of the answer.
 * @throws HttpError with a message that is safe to show
 */
export async function askGemini(call: GeminiCall): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new HttpError(503, 'no_ai', 'This feature is not switched on yet.')
  }
  const reservationId = await reserveBudget(call, Date.now())
  const stream = await send(call)
  let text = ''
  let finishReason: string | undefined
  let blockReason: string | undefined
  let usage: GeminiUsage = {}

  for await (const chunk of readSseJson<GeminiChunk>(stream)) {
    if (chunk.error) {
      console.error(`Gemini ${call.purpose} stream error`, chunk.error)
      throw BUSY
    }
    if (chunk.promptFeedback?.blockReason) blockReason = chunk.promptFeedback.blockReason
    if (chunk.usageMetadata) usage = chunk.usageMetadata
    const candidate = chunk.candidates?.[0]
    if (!candidate) continue
    if (candidate.finishReason) finishReason = candidate.finishReason
    for (const part of candidate.content?.parts ?? []) {
      if (part.thought || !part.text) continue
      text += part.text
      call.onText?.(text)
    }
  }

  const tokensIn = usage.promptTokenCount ?? 0
  // Thinking tokens are billed at the output token rate.
  const tokensOut = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0)
  await recordActualCost(reservationId, call.model, { tokensIn, tokensOut })
  checkStopReason(call, finishReason, blockReason)
  return text
}

/** Like askGemini, for calls with a schema. */
export async function askGeminiForJson(
  call: GeminiCall & { schema: Record<string, unknown> },
): Promise<unknown> {
  const text = await askGemini(call)
  try {
    return JSON.parse(text)
  } catch {
    console.error(
      `Gemini ${call.purpose} returned text that is not JSON (${text.length} characters)`,
    )
    throw new HttpError(502, 'ai_incomplete', 'The AI answer was cut short. Please try again.')
  }
}
