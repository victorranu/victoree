import type { ForgeEvent } from '../../shared/forge.js'
import { HttpError } from './http.js'

/**
 * Runs a build and streams its progress, one JSON object per line.
 * @param build does the work and returns the game's public id
 */
export function streamBuild(build: (emit: (event: ForgeEvent) => void) => Promise<string>) {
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
        emit({ type: 'done', publicId: await build(emit) })
      } catch (error) {
        const isKnown = error instanceof HttpError
        if (!isKnown) console.error('Forge build failed', error)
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
}
