import type { FocusKind, FocusSession } from './types'

/**
 * The timer is only timestamps. Nothing counts down, so a sleeping phone or a background tab cannot
 * make it wrong. Every function takes the current time (U1.2).
 */
export interface RunningTimer {
  clientId: string
  kind: FocusKind
  plannedS: number
  startedAtMs: number
  /** Total time spent paused before now */
  pausedMs: number
  /** When the current pause began, or null while running */
  pausedAtMs: number | null
}

/** Ending sooner than this is treated as a false start and not logged. */
export const MIN_LOGGED_S = 60

export function startTimer(
  kind: FocusKind,
  minutes: number,
  clientId: string,
  nowMs: number,
): RunningTimer {
  return {
    clientId,
    kind,
    plannedS: minutes * 60,
    startedAtMs: nowMs,
    pausedMs: 0,
    pausedAtMs: null,
  }
}

export function elapsedS(timer: RunningTimer, nowMs: number): number {
  const until = timer.pausedAtMs ?? nowMs
  return Math.max(0, (until - timer.startedAtMs - timer.pausedMs) / 1000)
}

export function remainingS(timer: RunningTimer, nowMs: number): number {
  return Math.max(0, timer.plannedS - elapsedS(timer, nowMs))
}

export function pauseTimer(timer: RunningTimer, nowMs: number): RunningTimer {
  return timer.pausedAtMs === null ? { ...timer, pausedAtMs: nowMs } : timer
}

export function resumeTimer(timer: RunningTimer, nowMs: number): RunningTimer {
  if (timer.pausedAtMs === null) return timer
  return { ...timer, pausedMs: timer.pausedMs + nowMs - timer.pausedAtMs, pausedAtMs: null }
}

/**
 * The log entry for a timer that is ending. A timer that ran out while the phone slept ended when
 * its time was up, not when the phone woke. Returns null for a false start.
 */
export function finishTimer(timer: RunningTimer, nowMs: number): FocusSession | null {
  const isComplete = remainingS(timer, nowMs) === 0
  const actualS = isComplete ? timer.plannedS : Math.floor(elapsedS(timer, nowMs))
  if (!isComplete && actualS < MIN_LOGGED_S) return null
  const endedAtMs = isComplete ? timer.startedAtMs + timer.pausedMs + timer.plannedS * 1000 : nowMs
  return {
    clientId: timer.clientId,
    kind: timer.kind,
    plannedS: timer.plannedS,
    actualS,
    startedAtMs: timer.startedAtMs,
    endedAtMs,
    note: '',
    updatedAtMs: nowMs,
  }
}

export function isRunningTimer(value: unknown): value is RunningTimer {
  if (typeof value !== 'object' || value === null) return false
  const timer = value as Record<string, unknown>
  return (
    typeof timer.clientId === 'string' &&
    ['focus', 'short', 'long'].includes(timer.kind as string) &&
    [timer.plannedS, timer.startedAtMs, timer.pausedMs].every(Number.isFinite) &&
    (timer.pausedAtMs === null || Number.isFinite(timer.pausedAtMs))
  )
}

/** "24:59". Rounds up, so a new timer shows its full length for its first second. */
export function formatClock(seconds: number): string {
  const whole = Math.ceil(seconds)
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`
}

/** "50m", "1h 40m" */
export function formatMinutes(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}
