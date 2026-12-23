import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { VisitorProvider } from './app/VisitorProvider'
import { FocusProvider } from './apps/focus/FocusProvider'
import './design/index.css'
import { router } from './router'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VisitorProvider>
      <FocusProvider>
        <RouterProvider router={router} />
      </FocusProvider>
    </VisitorProvider>
  </StrictMode>,
)

/** Pages that must open on a golf course with no signal are fetched ahead of time. */
async function saveForOffline(): Promise<void> {
  const { active } = await navigator.serviceWorker.ready
  await Promise.all([
    import('./apps/golf/GolfPage'),
    import('./apps/poker/PokerPage'),
    import('./apps/focus/FocusPage'),
    import('./apps/odds/OddsPage'),
  ])
  const urls = performance
    .getEntriesByType('resource')
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && url.pathname.startsWith('/assets/'))
    .map((url) => url.pathname)
  active?.postMessage({ type: 'save', urls: ['/', '/theme.js', ...new Set(urls)] })
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(saveForOffline)
      .catch((error: unknown) => console.warn('Offline mode is not available', error))
  })
}
