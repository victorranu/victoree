import { createContext, useContext } from 'react'
import type { RunningTimer } from './timer'
import type { FocusKind, LocalSession, Minutes } from './types'

export interface FocusOptions {
  hasSound: boolean
  isScreenKeptOn: boolean
  hasNotification: boolean
}

export interface FocusState {
  running: RunningTimer | null
  remainingS: number
  todayS: number
  sessions: LocalSession[]
  isLoaded: boolean
  /** True while older sessions may still be on the server */
  hasOlder: boolean
  minutes: Minutes
  options: FocusOptions
  justFinished: FocusKind | null
  start: (kind: FocusKind) => void
  pause: () => void
  resume: () => void
  finish: () => void
  setNote: (clientId: string, note: string) => void
  setMinutes: (minutes: Minutes) => void
  setOptions: (options: FocusOptions) => void
  loadOlder: () => Promise<void>
}

export const FocusContext = createContext<FocusState | null>(null)

export function useFocus(): FocusState {
  const state = useContext(FocusContext)
  if (!state) throw new Error('useFocus must be used inside FocusProvider')
  return state
}
