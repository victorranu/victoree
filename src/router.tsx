import { lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { NotFound, PageError } from './app/ErrorPages'
import { Shell } from './app/Shell'
import { HomePage } from './apps/home/HomePage'

const ArcadePage = lazy(() => import('./apps/arcade/ArcadePage'))
const BoardsPage = lazy(() => import('./apps/arcade/BoardsPage'))
const ForgePage = lazy(() => import('./apps/arcade/forge/ForgePage'))
const ForgeGamePage = lazy(() => import('./apps/arcade/forge/ForgeGamePage'))
const ForgeDraftPage = lazy(() => import('./apps/arcade/forge/ForgeDraftPage'))
const GolfPage = lazy(() => import('./apps/golf/GolfPage'))
const PokerPage = lazy(() => import('./apps/poker/PokerPage'))
const FocusPage = lazy(() => import('./apps/focus/FocusPage'))
const OddsPage = lazy(() => import('./apps/odds/OddsPage'))
const OwnerPage = lazy(() => import('./apps/owner/OwnerPage'))
const OwnerLinkPage = lazy(() => import('./apps/owner/OwnerLinkPage'))
const AboutPage = lazy(() => import('./apps/about/AboutPage'))

export const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <PageError />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/arcade', element: <ArcadePage /> },
      { path: '/arcade/g/:slug', element: <ArcadePage /> },
      { path: '/arcade/g/:slug/score/:playId', element: <ArcadePage /> },
      { path: '/arcade/leaderboard', element: <BoardsPage /> },
      { path: '/arcade/forge', element: <ForgePage /> },
      // Heat Sink moved into the arcade, so it has one leaderboard (DEC-030).
      { path: '/arcade/forge/heat-sink', element: <Navigate to="/arcade/g/heat-sink" replace /> },
      { path: '/arcade/forge/:publicId', element: <ForgeGamePage /> },
      { path: '/arcade/forge/:publicId/draft', element: <ForgeDraftPage /> },
      { path: '/arcade/forge/:publicId/score/:playId', element: <ForgeGamePage /> },
      { path: '/golf', element: <GolfPage /> },
      { path: '/poker', element: <PokerPage /> },
      { path: '/focus', element: <FocusPage /> },
      {
        // One page for all of these, so the box being typed in keeps its focus when the address changes.
        path: '/odds',
        element: <OddsPage />,
        children: [
          { index: true, element: null },
          { path: 'bet/:odds/:stake', element: null },
          { path: 'bet/:odds/:stake/hedge/:otherOdds/:otherStake', element: null },
        ],
      },
      { path: '/about', element: <AboutPage /> },
      { path: '/owner', element: <OwnerPage /> },
      { path: '/owner/link', element: <OwnerLinkPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
