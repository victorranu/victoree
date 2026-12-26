import { createContext, useContext } from 'react'
import type { WeekInfo } from '../../shared/week'
import type { Visit } from '../api/visit'

export interface VisitorState {
  /** null until the server answers, or while offline */
  visit: Visit | null
  /** Known right away. The server's answer replaces this device's own math. */
  week: WeekInfo
  isOffline: boolean
  /** Asks the server again, for example after something that makes the name theirs. */
  refresh: () => void
}

export const VisitorContext = createContext<VisitorState | null>(null)

export function useVisitor(): VisitorState {
  const state = useContext(VisitorContext)
  if (!state) throw new Error('useVisitor must be used inside VisitorProvider')
  return state
}
