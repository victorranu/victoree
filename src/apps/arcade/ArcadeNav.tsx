import { NavLink } from 'react-router'

const LINKS = [
  { to: '/arcade', label: 'Play', isExact: true },
  { to: '/arcade/leaderboard', label: 'Leaderboards', isExact: false },
  { to: '/arcade/forge', label: 'Make a game', isExact: false },
]

export function ArcadeNav() {
  return (
    <nav
      aria-label="World Circuit"
      className="mx-auto flex h-12 max-w-[600px] items-center justify-center gap-1"
    >
      {LINKS.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.isExact}
          className={({ isActive }) =>
            `flex min-h-10 items-center rounded-full px-4 text-[15px] font-semibold ${isActive ? 'bg-soft text-accent' : 'text-muted hover:text-ink'}`
          }
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}
