import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

const BOOT_TIMEOUT_MS = 4000

type RuntimeMessage =
  | { type: 'boot' | 'ready' | 'press' }
  | { type: 'over'; score: number }
  | { type: 'error'; message: string }

/** Trusts nothing: the sandboxed game can send any message it likes. */
function parseMessage(data: unknown): RuntimeMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const { type, score, message } = data as Record<string, unknown>
  if (type === 'boot' || type === 'ready' || type === 'press') return { type }
  if (type === 'over' && typeof score === 'number' && Number.isFinite(score) && score >= 0)
    return { type, score }
  if (type === 'error') return { type, message: String(message).slice(0, 300) }
  return null
}

export interface SandboxHandle {
  restart: () => void
}

/**
 * Runs generated code (CLAUDE.md rule 6). allow-scripts without allow-same-origin gives the game an
 * origin of its own: no cookies, no storage, no access to this page. The runtime page's own policy
 * blocks the network.
 */
export function SandboxFrame({
  code,
  title,
  isPaused,
  onPress,
  onOver,
  onFail,
  ref,
}: {
  code: string
  title: string
  isPaused: boolean
  onPress: () => void
  onOver: (score: number) => void
  onFail: (reason: string) => void
  ref: Ref<SandboxHandle>
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  // The frame has an opaque origin, so "*" is the only target that can reach it. Nothing private is sent.
  const post = (message: unknown) => frameRef.current?.contentWindow?.postMessage(message, '*')

  const handlers = useRef({ onPress, onOver, onFail })
  useEffect(() => {
    handlers.current = { onPress, onOver, onFail }
  })

  useEffect(() => {
    let isReady = false
    const timer = setTimeout(() => {
      if (!isReady) handlers.current.onFail('It took too long to start.')
    }, BOOT_TIMEOUT_MS)
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return
      const message = parseMessage(event.data)
      if (message?.type === 'boot') post({ type: 'load', code })
      if (message?.type === 'ready') isReady = true
      if (message?.type === 'press') handlers.current.onPress()
      if (message?.type === 'over') handlers.current.onOver(message.score)
      if (message?.type === 'error') {
        isReady = true
        handlers.current.onFail(message.message)
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('message', onMessage)
    }
  }, [code])

  useEffect(() => post({ type: 'pause', isPaused }), [isPaused])
  useImperativeHandle(ref, () => ({ restart: () => post({ type: 'restart' }) }), [])

  return (
    <iframe
      ref={frameRef}
      title={title}
      src="/forge-runtime.html"
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      className="block aspect-square w-full rounded-lg border-0 bg-[#0f1117]"
    />
  )
}
