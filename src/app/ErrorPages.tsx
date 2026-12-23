import { Link, useRouteError } from 'react-router'
import { Button } from '../design/ui'

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Nothing here</h1>
      <p className="mt-2 text-muted">That page does not exist. The good stuff is one tap away.</p>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center font-semibold underline">
        Go home
      </Link>
    </div>
  )
}

export function PageError() {
  const error = useRouteError()
  console.error('Page failed to load', error)
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">That did not load</h1>
      <p className="mt-2 mb-6 text-muted">
        Check your connection and try again. Anything you entered is saved.
      </p>
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </div>
  )
}
