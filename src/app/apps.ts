import type { IconName } from '../design/ui'

export interface AppLink {
  path: string
  name: string
  icon: IconName
  accent: string
  isTab: boolean
}

/** The order here is the order everywhere. Phones show all but About as tabs; About is on Home. */
export const APPS: readonly AppLink[] = [
  { path: '/', name: 'Home', icon: 'home', accent: 'var(--ink)', isTab: true },
  { path: '/arcade', name: 'Arcade', icon: 'arcade', accent: 'var(--arcade)', isTab: true },
  { path: '/golf', name: 'Golf', icon: 'golf', accent: 'var(--golf)', isTab: true },
  { path: '/poker', name: 'Poker', icon: 'poker', accent: 'var(--poker)', isTab: true },
  { path: '/focus', name: 'Focus', icon: 'focus', accent: 'var(--focus)', isTab: true },
  { path: '/odds', name: 'Odds', icon: 'odds', accent: 'var(--odds)', isTab: true },
  { path: '/about', name: 'About', icon: 'about', accent: 'var(--about)', isTab: false },
]

export function appAt(pathname: string): AppLink {
  return APPS.find((app) => app.path !== '/' && pathname.startsWith(app.path)) ?? APPS[0]
}
