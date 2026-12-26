import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import { getSessions, holdNameForTimer, saveSessions } from '../../api/focus'
import { useVisitor } from '../../app/visitor-context'
import { useStored } from '../../design/storage'
import { useNow } from '../../design/useNow'
import { playChime, unlockSound } from './chime'
import { FocusContext, type FocusOptions, type FocusState } from './focus-context'
import { focusOnDay, markSaved, mergeSessions, newestFirst } from './log'
import { loadLocal, saveLocal } from './store'
import {
  finishTimer,
  isRunningTimer,
  pauseTimer,
  remainingS,
  resumeTimer,
  startTimer,
  type RunningTimer,
} from './timer'
import {
  DEFAULT_MINUTES,
  KIND_NAMES,
  MAX_MINUTES,
  type FocusKind,
  type FocusSession,
  type LocalSession,
  type Minutes,
} from './types'
import { useWakeLock } from './useWakeLock'

const TICK_MS = 250
const IDLE_TICK_MS = 30_000
const SYNC_DELAY_MS = 700
const BATCH_SIZE = 50

const isMinutes = (value: unknown): value is Minutes =>
  typeof value === 'object' &&
  value !== null &&
  (['focus', 'short', 'long'] as const).every((kind) => {
    const minutes = (value as Minutes)[kind]
    return Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES
  })
const isOptions = (value: unknown): value is FocusOptions =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as FocusOptions).hasSound === 'boolean'
const isTimerOrNull = (value: unknown): value is RunningTimer | null =>
  value === null || isRunningTimer(value)

/** Sends only what the server stores. */
function forServer({ isDirty, ...session }: LocalSession): FocusSession {
  void isDirty
  return session
}

/**
 * Holds the timer and the log for the whole site, so a session finishes and is logged on any page.
 */
export function FocusProvider({ children }: { children: ReactNode }) {
  const { visit } = useVisitor()
  const [running, setRunning] = useStored<RunningTimer | null>(
    'vr-focus-timer',
    isTimerOrNull,
    () => null,
  )
  const [minutes, setMinutes] = useStored('vr-focus-minutes', isMinutes, () => DEFAULT_MINUTES)
  const [options, setOptions] = useStored('vr-focus-options', isOptions, () => ({
    hasSound: true,
    isScreenKeptOn: false,
    hasNotification: false,
  }))
  const [sessions, setSessions] = useState<LocalSession[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [cursor, setCursor] = useState<string | null | undefined>(undefined)
  const [justFinished, setJustFinished] = useState<FocusKind | null>(null)
  const now = useNow(running && running.pausedAtMs === null ? TICK_MS : IDLE_TICK_MS)
  // The tick may be older than a timer that has just started.
  const nowMs = running ? Math.max(now, running.startedAtMs) : now
  const left = running ? remainingS(running, nowMs) : 0
  useWakeLock(options.isScreenKeptOn && running !== null && running.pausedAtMs === null)

  useEffect(() => {
    loadLocal()
      .then((stored) =>
        setSessions((current) =>
          mergeSessions(current, stored).map(
            (session) => stored.find((s) => s.clientId === session.clientId) ?? session,
          ),
        ),
      )
      .catch((error: unknown) =>
        console.warn('This browser will not keep a log on the device', error),
      )
      .finally(() => setIsLoaded(true))
  }, [])

  // Every change is written to the device first.
  const written = useRef(new Map<string, LocalSession>())
  useEffect(() => {
    const changed = sessions.filter((session) => written.current.get(session.clientId) !== session)
    for (const session of changed) written.current.set(session.clientId, session)
    saveLocal(changed).catch((error: unknown) =>
      console.warn('Could not save the log on this device', error),
    )
  }, [sessions])

  const add = useCallback((session: FocusSession) => {
    setSessions((current) =>
      current.some((existing) => existing.clientId === session.clientId)
        ? current
        : [{ ...session, isDirty: true }, ...current].sort(newestFirst),
    )
  }, [])

  const isTimeUp = running !== null && running.pausedAtMs === null && left === 0
  useEffect(() => {
    if (!isTimeUp || !running) return
    const session = finishTimer(running, Date.now())
    if (!session) return
    // Reacting to the clock is the point of this effect.
    /* eslint-disable react-hooks/set-state-in-effect */
    add(session)
    setJustFinished(running.kind)
    setRunning(null)
    /* eslint-enable react-hooks/set-state-in-effect */
    if (options.hasSound) playChime()
    if (
      options.hasNotification &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification(`${KIND_NAMES[running.kind]} done`, {
        body: 'Add a note while it is fresh.',
      })
    }
  }, [isTimeUp, running, add, setRunning, options])

  // Send what the server does not have, shortly after the last change, and again when back online.
  const dirty = useMemo(() => sessions.filter((session) => session.isDirty), [sessions])
  const canSync = visit !== null
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const again = () => setRetry((count) => count + 1)
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [])
  useEffect(() => {
    if (!canSync || dirty.length === 0) return
    const timer = setTimeout(() => {
      const batch = dirty.slice(0, BATCH_SIZE).map(forServer)
      saveSessions(batch).then(
        () => setSessions((current) => markSaved(current, batch)),
        (error: unknown) => {
          if (!(error instanceof ApiError)) throw error
          console.warn('The log will sync later', error.message)
          setTimeout(() => setRetry((count) => count + 1), IDLE_TICK_MS)
        },
      )
    }, SYNC_DELAY_MS)
    return () => clearTimeout(timer)
  }, [canSync, dirty, retry])

  // On start, on resume, and when the page opens again with a timer running.
  useEffect(() => {
    if (!canSync || !running || running.pausedAtMs !== null) return
    holdNameForTimer(remainingS(running, Date.now())).catch((error: unknown) => {
      if (!(error instanceof ApiError)) throw error
      console.warn('The name was not held for the timer', error.message)
    })
  }, [canSync, running])

  // undefined = nothing asked yet, null = the server has nothing older
  const isLoading = useRef(false)
  const loadOlder = useCallback(async () => {
    if (!canSync || cursor === null || isLoading.current) return
    isLoading.current = true
    try {
      const page = await getSessions(cursor ?? null)
      setSessions((current) => mergeSessions(current, page.sessions))
      setCursor(page.next)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      console.warn('Older sessions did not load', error.message)
    } finally {
      isLoading.current = false
    }
  }, [canSync, cursor])
  useEffect(() => {
    // The first page brings back a log this browser may have lost.
    // It only sets state after the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (canSync && isLoaded && cursor === undefined) void loadOlder()
  }, [canSync, isLoaded, cursor, loadOlder])

  const start = useCallback(
    (kind: FocusKind) => {
      unlockSound()
      setJustFinished(null)
      setRunning(startTimer(kind, minutes[kind], crypto.randomUUID(), Date.now()))
    },
    [minutes, setRunning],
  )
  const pause = useCallback(() => setRunning((t) => t && pauseTimer(t, Date.now())), [setRunning])
  const resume = useCallback(() => {
    unlockSound()
    setRunning((t) => t && resumeTimer(t, Date.now()))
  }, [setRunning])
  const finish = useCallback(() => {
    const session = running && finishTimer(running, Date.now())
    if (session) add(session)
    setRunning(null)
  }, [running, add, setRunning])
  const setNote = useCallback((clientId: string, note: string) => {
    setSessions((current) =>
      current.map((session) =>
        session.clientId === clientId && session.note !== note
          ? {
              ...session,
              note,
              updatedAtMs: Math.max(Date.now(), session.updatedAtMs + 1),
              isDirty: true,
            }
          : session,
      ),
    )
  }, [])

  const state: FocusState = {
    running,
    remainingS: left,
    todayS: focusOnDay(sessions, now),
    sessions,
    isLoaded,
    hasOlder: canSync && cursor !== null,
    minutes,
    options,
    justFinished,
    start,
    pause,
    resume,
    finish,
    setNote,
    setMinutes,
    setOptions,
    loadOlder,
  }
  return <FocusContext value={state}>{children}</FocusContext>
}
