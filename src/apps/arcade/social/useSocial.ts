import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../api/client'
import { getSocial, setLiked, type Social } from '../../../api/social'
import { useVisitor } from '../../../app/visitor-context'

const PROBLEM_SHOWN_MS = 4000

/** The hearts for one game. Nothing is asked until the game is on screen. */
export function useSocial(gameId: string, isVisible: boolean) {
  const { visit } = useVisitor()
  const [social, setSocial] = useState<Social | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const isSending = useRef(false)
  const moniker = visit?.moniker

  const reload = useCallback(
    (signal?: AbortSignal) =>
      getSocial(gameId, signal).then(setSocial, (error: unknown) => {
        if (!(error instanceof ApiError) && (error as Error).name !== 'AbortError') throw error
      }),
    [gameId],
  )
  useEffect(() => {
    if (!isVisible || !moniker) return
    const abort = new AbortController()
    void reload(abort.signal)
    return () => abort.abort()
  }, [isVisible, moniker, reload])

  useEffect(() => {
    if (!problem) return
    const timer = setTimeout(() => setProblem(null), PROBLEM_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [problem])

  const toggleLike = async () => {
    if (!social || isSending.current) return
    const isLiked = !social.isLiked
    isSending.current = true
    // The heart answers the finger right away. The server's count replaces it.
    setSocial({ ...social, isLiked, likes: social.likes + (isLiked ? 1 : -1) })
    try {
      setSocial(await setLiked(gameId, isLiked))
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setSocial(social)
      setProblem(error.message)
    } finally {
      isSending.current = false
    }
  }
  return { social, problem, toggleLike, reload }
}
