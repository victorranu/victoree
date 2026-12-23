import { Link, useLocation } from 'react-router'

const LINKS = [
  { to: '/arcade', label: 'Play' },
  { to: '/arcade/leaderboard', label: 'Leaderboards' },
  { to: '/arcade/forge', label: 'Make a game' },
]

export function ArcadeNav() {
  const { pathname } = useLocation()
  // Links to one game, /arcade/g/..., open the feed, so they count as Play.
  const current = LINKS.slice(1).find((link) => pathname.startsWith(link.to)) ?? LINKS[0]
  return (
    <nav
      aria-label="World Circuit"
      className="mx-auto flex h-12 max-w-[600px] items-center justify-center gap-1"
    >
      {LINKS.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          aria-current={link === current ? 'page' : undefined}
          className={`flex min-h-10 items-center rounded-full px-4 text-[15px] font-semibold ${link === current ? 'bg-soft text-accent' : 'text-muted hover:text-ink'}`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  )
}
