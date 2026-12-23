import { useEffect, useRef, useState, type ReactNode } from 'react'
import { weekAt } from '../../shared/week'
import { ApiError } from '../api/client'
import { recordVisit, type Visit } from '../api/visit'
import { useNow } from '../design/useNow'
import { VisitorContext } from './visitor-context'

const CHECK_EVERY_MS = 30_000
/** Matches the server's idea of a new visit, so coming back after lunch counts. */
const ASK_AGAIN_AFTER_MS = 30 * 60_000

export function VisitorProvider({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState<Visit | null>(null)
  const [isOffline, setIsOffline] = useState(false)
  const askedAtMs = useRef(0)
  const now = useNow(CHECK_EVERY_MS)
  const hasWeekEnded = visit !== null && now >= visit.week.endsAtMs

  useEffect(() => {
    const isDue = now - askedAtMs.current > ASK_AGAIN_AFTER_MS
    if (document.hidden || !(isDue || hasWeekEnded || isOffline)) return
    askedAtMs.current = now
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
  }, [now, hasWeekEnded, isOffline])

  const week = visit && !hasWeekEnded ? visit.week : weekAt(now)
  return <VisitorContext value={{ visit, week, isOffline }}>{children}</VisitorContext>
}
