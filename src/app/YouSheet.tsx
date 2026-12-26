import { useEffect } from 'react'
import { Link } from 'react-router'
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
  const { visit, refresh } = useVisitor()
  const [theme, setTheme] = useTheme()
  // They may have earned the name since the page opened.
  useEffect(refresh, [refresh])
  return (
    <Sheet title={visit ? `You are ${visit.moniker}` : 'You are offline'} onClose={onClose}>
      <p className="text-muted">
        {visit
          ? `${visit.isOwner ? 'That is you on every browser you have linked.' : visit.isNameKept ? 'That is this device’s name, and how you appear on the leaderboards. No sign-up.' : 'That is your name for now. Finish a game or a Focus session, make a game, leave a comment, or come back another day, and it is yours.'} Visit ${visit.visitCount}, ${visit.weekVisits} this week.`
          : 'Your name will show up here when you are back online. Golf, Poker and Focus still work.'}
      </p>
      {visit?.isOwner && (
        <Link
          to="/owner"
          onClick={onClose}
          className="mt-4 flex min-h-11 items-center justify-center rounded-full bg-soft font-semibold"
        >
          Owner page
        </Link>
      )}
      <h3 className="mt-6 mb-2 text-sm font-semibold">Appearance</h3>
      <Segmented label="Appearance" options={THEMES} value={theme} onChange={setTheme} />
    </Sheet>
  )
}
