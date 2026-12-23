import { useEffect, useState } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'

const KEY = 'vr-theme' // also read by public/theme.js before the first paint
const PAGE_COLORS = { light: '#ffffff', dark: '#0e0e11' }

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'dark' || saved === 'system' ? saved : 'light'
  } catch {
    return 'light'
  }
}

function apply(choice: ThemeChoice, isSystemDark: boolean): void {
  const theme = choice === 'dark' || (choice === 'system' && isSystemDark) ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLORS[theme])
}

/** Light unless this device chose otherwise (DEC-006). */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState(readChoice)
  useEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    const update = () => apply(choice, system.matches)
    update()
    system.addEventListener('change', update)
    return () => system.removeEventListener('change', update)
  }, [choice])
  const choose = (next: ThemeChoice) => {
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage is blocked, so the choice lasts until the page closes.
    }
    setChoice(next)
  }
  return [choice, choose]
}
