import { Suspense, useEffect, useState, type CSSProperties } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Icon } from '../design/ui'
import { APPS, appAt } from './apps'
import { useVisitor } from './visitor-context'
import { YouSheet } from './YouSheet'

const TABS = APPS.filter((app) => app.isTab)

function TopBar({ onOpenYou }: { onOpenYou: () => void }) {
  const { visit, week, isOffline } = useVisitor()
  return (
    <header className="fixed inset-x-0 top-0 z-30 h-(--top) border-b border-line bg-page">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          to="/"
          className="flex min-h-11 shrink-0 items-center text-base font-bold sm:text-[17px] tracking-tight"
        >
          Sweet Victoree
        </Link>
        <nav aria-label="Main" className="hidden gap-1 md:flex">
          {APPS.slice(1).map((app) => (
            <NavLink
              key={app.path}
              to={app.path}
              className={({ isActive }) =>
                `flex min-h-9 items-center rounded-full px-3 text-[15px] font-medium transition ${isActive ? 'bg-soft text-accent' : 'text-muted hover:text-ink'}`
              }
            >
              {app.name}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={onOpenYou}
          aria-haspopup="dialog"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold"
        >
          <span className="shrink-0 text-muted">
            {/* Room for "Sweet Victoree" next to the longest neighborhood names on a phone. */}
            <span className="sm:hidden">Wk</span>
            <span className="hidden sm:inline">Week</span> {week.weekNo}
          </span>
          <span className="min-w-0 truncate rounded-full bg-soft px-3 py-1.5">
            {visit?.moniker ?? (isOffline ? 'Offline' : '…')}
          </span>
        </button>
      </div>
    </header>
  )
}

function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 h-(--tabs) border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid h-14 grid-cols-5">
        {TABS.map((app) => (
          <NavLink
            key={app.path}
            to={app.path}
            end={app.path === '/'}
            style={{ '--accent': app.accent } as CSSProperties}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-accent' : 'text-muted'}`
            }
          >
            <Icon name={app.icon} />
            {app.name}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function Shell() {
  const { pathname, state } = useLocation()
  // Set when only the address changes while someone is typing, so the page must not jump.
  const isSamePage = (state as { isSamePage?: boolean } | null)?.isSamePage === true
  const [isYouOpen, setIsYouOpen] = useState(false)
  const app = appAt(pathname)

  useEffect(() => {
    document.title = app.path === '/' ? 'Sweet Victoree' : `${app.name} · Sweet Victoree`
    if (!isSamePage) window.scrollTo(0, 0)
  }, [app, pathname, isSamePage])

  return (
    <div
      style={{ '--accent': app.accent } as CSSProperties}
      className="min-h-dvh pt-(--top) pb-(--tabs) [--tabs:calc(3.5rem+env(safe-area-inset-bottom))] [--top:3.5rem] md:[--tabs:0px]"
    >
      <TopBar onOpenYou={() => setIsYouOpen(true)} />
      <main>
        <Suspense fallback={<div className="h-[60dvh]" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      <TabBar />
      {isYouOpen && <YouSheet onClose={() => setIsYouOpen(false)} />}
    </div>
  )
}
