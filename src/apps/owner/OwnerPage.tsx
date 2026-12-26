import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { NotFound } from '../../app/ErrorPages'
import { useVisitor } from '../../app/visitor-context'
import { ApiError } from '../../api/client'
import { doAsOwner, getOwnerOverview, type OwnerAction, type OwnerOverview } from '../../api/owner'
import { ConfirmButton } from '../../design/ConfirmButton'
import { Button, Notice, PageTitle } from '../../design/ui'

const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const formatDay = (ms: number) => dayFormat.format(ms)

function Section({
  title,
  empty,
  children,
}: {
  title: string
  empty: string
  children: ReactNode[]
}) {
  return (
    <section className="mb-10">
      <h2 className="mb-1 text-xl font-bold tracking-tight">{title}</h2>
      {children.length > 0 ? <ul>{children}</ul> : <p className="py-2 text-muted">{empty}</p>}
    </section>
  )
}

function Row({
  title,
  detail,
  children,
}: {
  title: ReactNode
  detail: string
  children?: ReactNode
}) {
  return (
    <li className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3">
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">{title}</p>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  )
}

function Dashboard() {
  const { refresh } = useVisitor()
  const [overview, setOverview] = useState<OwnerOverview | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(
    () =>
      getOwnerOverview().then(setOverview, (error: unknown) => {
        if (!(error instanceof ApiError)) throw error
        setProblem(error.message)
      }),
    [],
  )
  useEffect(() => void load(), [load])

  const run = async (action: OwnerAction, isThisBrowser = false) => {
    setProblem(null)
    try {
      await doAsOwner(action)
      if (isThisBrowser) refresh()
      else await load()
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
      <PageTitle title="Owner" />
      {problem && (
        <div className="mb-6">
          <Notice tone="warn">{problem}</Notice>
        </div>
      )}
      {overview && (
        <>
          <Section title="Your browsers" empty="None.">
            {overview.browsers.map((browser) => (
              <Row
                key={browser.id}
                title={`${browser.label}${browser.isThisOne ? ' (this one)' : ''}`}
                detail={`Linked ${formatDay(browser.linkedAtMs)}, last here ${formatDay(browser.lastSeenAtMs)}`}
              >
                <ConfirmButton
                  label="Unlink"
                  onConfirm={() =>
                    void run({ action: 'unlink', id: browser.id }, browser.isThisOne)
                  }
                />
              </Row>
            ))}
          </Section>
          <Section title="Made games" empty="Nobody has made one yet.">
            {overview.games.map((game) => (
              <Row
                key={game.publicId}
                title={
                  game.isHidden ? (
                    game.title
                  ) : (
                    <Link to={`/arcade/forge/${game.publicId}`} className="hover:underline">
                      {game.title}
                    </Link>
                  )
                }
                detail={`${game.maker ? `By ${game.maker}` : 'Built in'}${game.isHidden ? ', hidden' : ''}`}
              >
                {game.makerId !== null && !game.isMakerBlocked && (
                  <ConfirmButton
                    label="Block"
                    onConfirm={() => void run({ action: 'block', id: game.makerId! })}
                  />
                )}
                <Button
                  kind="quiet"
                  className="px-4"
                  onClick={() =>
                    void run({
                      action: game.isHidden ? 'showGame' : 'hideGame',
                      publicId: game.publicId,
                    })
                  }
                >
                  {game.isHidden ? 'Show' : 'Hide'}
                </Button>
              </Row>
            ))}
          </Section>
          <Section title="Blocked" empty="Nobody.">
            {overview.blocked.map((person) => (
              <Row key={person.id} title={person.moniker} detail="Cannot like, comment or report">
                <Button
                  kind="quiet"
                  className="px-4"
                  onClick={() => void run({ action: 'unblock', id: person.id })}
                >
                  Unblock
                </Button>
              </Row>
            ))}
          </Section>
        </>
      )}
    </div>
  )
}

/** Only on Victor's linked browsers. The server checks every request again (DEC-043). */
export default function OwnerPage() {
  const { visit, isOffline } = useVisitor()
  if (!visit) return <div className="h-[60dvh]" aria-busy={!isOffline} />
  return visit.isOwner ? <Dashboard /> : <NotFound />
}
