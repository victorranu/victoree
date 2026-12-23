export type FocusKind = 'focus' | 'short' | 'long'

/** One finished session. Times are epoch milliseconds from this device's clock. */
export interface FocusSession {
  clientId: string
  kind: FocusKind
  plannedS: number
  actualS: number
  startedAtMs: number
  endedAtMs: number
  note: string
  updatedAtMs: number
}

/** A session on this device. isDirty means the server does not have this version yet. */
export interface LocalSession extends FocusSession {
  isDirty: boolean
}

export type Minutes = Record<FocusKind, number>

export const KIND_NAMES: Record<FocusKind, string> = {
  focus: 'Focus',
  short: 'Short break',
  long: 'Long break',
}
export const DEFAULT_MINUTES: Minutes = { focus: 25, short: 5, long: 15 }
export const MAX_MINUTES = 180
export const NOTE_MAX_CHARS = 2000
