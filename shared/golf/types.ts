/** A golf round. Totals are never stored: everything is worked out from the holes. */

export interface GolfPlayer {
  id: string
  name: string
}

export type WolfChoice = 'partner' | 'lone' | 'blind'
export type WolfOutcome = 'wolf' | 'field' | 'tie'

/** Points for each result. Winners are paid per player, so 2 means 2 points each. */
export interface WolfPoints {
  teamWin: number
  teamLoss: number
  loneWin: number
  loneLoss: number
  blindWin: number
  blindLoss: number
  tie: number
}

export interface WolfHole {
  /** Overrides the rotation */
  wolfId?: string
  choice?: WolfChoice
  partnerId?: string
  /** Overrides the winner worked out from strokes */
  outcome?: WolfOutcome
}

export interface GolfHole {
  number: number
  par: number
  strokes: Record<string, number>
  putts: Record<string, number>
  wolf: WolfHole
  /** Wolf points read from a paper card. When present they replace the worked-out points. */
  wolfPoints?: Record<string, number>
  /** Hand-entered skin winner, or 'none'. Used only when skins are entered by hand. */
  skinId?: string
  /** Who three-putted, in the order it happened */
  threePutts: string[]
  /** Who earned a flagstick, in the order it happened */
  flagsticks: string[]
}

/** 'auto' is the last player to do it. */
export type Holder = 'auto' | 'nobody' | (string & {})

export interface GolfSettings {
  unitCents: number
  wolf: { isOn: boolean; points: WolfPoints; lastHoles: 'rotate' | 'trailing' }
  skins: { isOn: boolean; source: 'strokes' | 'manual'; isCarryover: boolean }
  snake: {
    isOn: boolean
    penaltyCents: number
    holder: Holder
    extraCount: number
    isExact: boolean
  }
  flagstick: {
    isOn: boolean
    unitCents: number
    holder: Holder
    extraCount: number
    funding: 'split' | 'everyone'
  }
}

export interface GolfRound {
  id: string
  players: GolfPlayer[]
  holes: GolfHole[]
  settings: GolfSettings
  /** 'totals' skips the holes: type each player's wolf points and skins, like the original app. */
  mode: 'holes' | 'totals'
  totals: Record<string, { wolfPoints: number; skins: number }>
}

export const DEFAULT_WOLF_POINTS: WolfPoints = {
  teamWin: 2,
  teamLoss: 3,
  loneWin: 4,
  loneLoss: 1,
  blindWin: 6,
  blindLoss: 2,
  tie: 0,
}

export const DEFAULT_SETTINGS: GolfSettings = {
  unitCents: 100,
  wolf: { isOn: true, points: DEFAULT_WOLF_POINTS, lastHoles: 'rotate' },
  skins: { isOn: true, source: 'strokes', isCarryover: false },
  snake: { isOn: false, penaltyCents: 100, holder: 'auto', extraCount: 0, isExact: false },
  flagstick: { isOn: false, unitCents: 100, holder: 'auto', extraCount: 0, funding: 'split' },
}

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const MIN_WOLF_PLAYERS = 3

export function emptyHole(number: number, par = 4): GolfHole {
  return { number, par, strokes: {}, putts: {}, wolf: {}, threePutts: [], flagsticks: [] }
}
