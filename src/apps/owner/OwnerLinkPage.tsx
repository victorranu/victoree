import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { OWNER_NEIGHBORHOOD } from '../../../shared/neighborhoods'
import { ApiError } from '../../api/client'
import { linkThisBrowser } from '../../api/owner'
import { useVisitor } from '../../app/visitor-context'
import { Button, Notice } from '../../design/ui'

/** Where a private link opens. Opening it does nothing. Only the button uses it up. */
export default function OwnerLinkPage() {
  const { visit } = useVisitor()
  const code = useLocation().hash.slice(1)
  const [isLinking, setIsLinking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const link = async () => {
    setIsLinking(true)
    setProblem(null)
    try {
      await linkThisBrowser(code)
      // A fresh start, so the whole site picks up the new name and the shared Focus log.
      window.location.replace('/owner')
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
      setIsLinking(false)
    }
  }

  if (visit?.isOwner)
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-3xl font-bold tracking-tight">You are {OWNER_NEIGHBORHOOD}</h1>
        <p className="mt-2 text-muted">This browser is linked.</p>
        <Link
          to="/owner"
          className="mt-6 inline-flex min-h-11 items-center font-semibold underline"
        >
          Owner page
        </Link>
      </div>
    )
  return (
    <div className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight text-balance">
        Make this browser {OWNER_NEIGHBORHOOD}?
      </h1>
      {code === '' ? (
        <p className="mt-3 text-muted">This page only works from a private link.</p>
      ) : (
        <>
          <p className="mt-3 text-muted">
            Everything already on this browser moves to {OWNER_NEIGHBORHOOD}: its scores, Focus
            sessions, made games, likes and comments
            {visit ? `. The name ${visit.moniker} goes back in the pot.` : '.'}
          </p>
          <p className="mt-3 text-muted">
            Moved scores and sessions stay with {OWNER_NEIGHBORHOOD}, even if you unlink this
            browser later.
          </p>
          <Button
            className="mt-6 min-h-12 w-full"
            disabled={!visit || isLinking}
            onClick={() => void link()}
          >
            {isLinking ? 'Linking…' : `Make this browser ${OWNER_NEIGHBORHOOD}`}
          </Button>
        </>
      )}
      {problem && (
        <div className="mt-5">
          <Notice tone="warn">{problem}</Notice>
        </div>
      )}
    </div>
  )
}
