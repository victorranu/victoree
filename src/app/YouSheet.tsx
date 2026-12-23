import { Link } from 'react-router'
import { Icon, Segmented, Sheet } from '../design/ui'
import { APPS } from './apps'
import { useTheme, type ThemeChoice } from './theme'
import { useVisitor } from './visitor-context'

const THEMES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
]

/** Who you are here, how it looks, and the pages that are not tabs on a phone. */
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
      <nav aria-label="More" className="mt-6 border-t border-line md:hidden">
        {APPS.filter((app) => !app.isTab).map((app) => (
          <Link
            key={app.path}
            to={app.path}
            onClick={onClose}
            className="flex min-h-14 items-center gap-3 border-b border-line font-semibold"
          >
            <span style={{ color: app.accent }}>
              <Icon name={app.icon} />
            </span>
            <span className="flex-1">{app.name}</span>
            <span className="text-muted">
              <Icon name="chevron" size={18} />
            </span>
          </Link>
        ))}
      </nav>
    </Sheet>
  )
}
