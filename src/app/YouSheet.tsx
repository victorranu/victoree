import { Segmented, Sheet } from '../design/ui'
import { useTheme, type ThemeChoice } from './theme'
import { useVisitor } from './visitor-context'

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
]

/** Who you are here, and how it looks. */
export function YouSheet({ onClose }: { onClose: () => void }) {
  const { visit } = useVisitor()
  const [theme, setTheme] = useTheme()
  return (
    <Sheet title={visit ? `You are ${visit.moniker}` : 'You are offline'} onClose={onClose}>
      <p className="text-muted">
        {visit
          ? `That is this device’s name, and how you appear on the leaderboards. No sign-up. Visit ${visit.visitCount}, ${visit.weekVisits} this week.`
          : 'Your name will show up here when you are back online. Golf, Poker and Focus still work.'}
      </p>
      <h3 className="mt-6 mb-2 text-sm font-semibold">Appearance</h3>
      <Segmented label="Appearance" options={THEMES} value={theme} onChange={setTheme} />
    </Sheet>
  )
}
