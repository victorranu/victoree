import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { weekAt } from '../../shared/week'
import { ApiError } from '../api/client'
import { recordVisit, type Visit } from '../api/visit'
import { useNow } from '../design/useNow'
import { VisitorContext } from './visitor-context'

const CHECK_EVERY_MS = 30_000
/** Well inside the 30 minutes the server holds a name, so someone using the site never loses it. */
const ASK_AGAIN_AFTER_MS = 10 * 60_000
/** What a person does. A page left open on a desk does none of it. */
const SIGNS_OF_LIFE = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const

export function VisitorProvider({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState<Visit | null>(null)
  const [isOffline, setIsOffline] = useState(false)
  const askedAtMs = useRef(0)
  const now = useNow(CHECK_EVERY_MS)
  const hasWeekEnded = visit !== null && now >= visit.week.endsAtMs

  const refresh = useCallback(() => {
    askedAtMs.current = Date.now()
    recordVisit().then(
      (next) => {
        setVisit(next)
        setIsOffline(false)
      },
      (error: unknown) => {
        if (!(error instanceof ApiError)) throw error
        setIsOffline(true)
      },
    )
  }, [])

  useEffect(() => {
    if (document.hidden) return
    if (askedAtMs.current === 0 || hasWeekEnded || isOffline) refresh()
  }, [now, hasWeekEnded, isOffline, refresh])

  useEffect(() => {
    const onLife = () => {
      if (!document.hidden && Date.now() - askedAtMs.current > ASK_AGAIN_AFTER_MS) refresh()
    }
    document.addEventListener('visibilitychange', onLife)
    for (const sign of SIGNS_OF_LIFE)
      window.addEventListener(sign, onLife, { capture: true, passive: true })
    return () => {
      document.removeEventListener('visibilitychange', onLife)
      for (const sign of SIGNS_OF_LIFE) window.removeEventListener(sign, onLife, { capture: true })
    }
  }, [refresh])

  const week = visit && !hasWeekEnded ? visit.week : weekAt(now)
  return <VisitorContext value={{ visit, week, isOffline, refresh }}>{children}</VisitorContext>
}
