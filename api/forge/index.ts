import { MAX_PROMPT_CHARS, type ForgeEvent } from '../../shared/forge.js'
import { isForgeReady } from '../_lib/ai-budget.js'
import { LIMITS } from '../_lib/config.js'
import { buildForgeGame } from '../_lib/forge-build.js'
import { recentForgeGames } from '../_lib/forge-games.js'
import { HttpError, json, readJson, requireString, route } from '../_lib/http.js'
import { findDevice, requireDevice } from '../_lib/identity.js'
import { ipHash, useLimit, usesLeft } from '../_lib/ratelimit.js'

/** GET: games to try, and how many this device can still make today. */
export const GET = route(async (request) => {
  const found = await findDevice(request)
  const [recent, left] = await Promise.all([
    recentForgeGames(),
    found
      ? usesLeft(`forge:${found.device.id}`, LIMITS.forgePerDevice, Date.now())
      : LIMITS.forgePerDevice.max,
  ])
  return json({ recent, left, perDay: LIMITS.forgePerDevice.max })
})

/** POST { prompt }: builds a game and streams progress, one JSON object per line. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  const prompt = requireString(await readJson(request), 'prompt', MAX_PROMPT_CHARS).trim()
  if (prompt.length < 8)
    throw new HttpError(400, 'too_short', 'Tell us a little more about the game.')
  if (!isForgeReady()) throw new HttpError(503, 'no_ai', 'Forge is not switched on yet.')
  const nowMs = Date.now()
  const message = 'That is all the games for today. Come back tomorrow for more.'
  await useLimit(`forge-ip:${ipHash(request, nowMs)}`, LIMITS.forgePerIp, nowMs, message)
  await useLimit(`forge:${device.id}`, LIMITS.forgePerDevice, nowMs, message)

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let isOpen = true
      const emit = (event: ForgeEvent) => {
        if (!isOpen) return
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          // The visitor left. The game still finishes and is saved, so only the updates stop.
          isOpen = false
        }
      }
      try {
        emit({ type: 'done', publicId: await buildForgeGame(prompt, device.id, emit) })
      } catch (error) {
        if (!(error instanceof HttpError)) console.error('Forge build failed', error)
        const isKnown = error instanceof HttpError
        emit({
          type: 'failed',
          message: isKnown ? error.message : 'Something broke while building. Please try again.',
        })
      }
      if (isOpen) controller.close()
    },
  })
  return new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' },
  })
})
