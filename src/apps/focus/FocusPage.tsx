import { useEffect, useRef, useState } from 'react'
import { Button, FIELD, IconButton, PageTitle, Segmented, Sheet, Toggle } from '../../design/ui'
import { useFocus } from './focus-context'
import { groupByDay } from './log'
import { formatClock, formatMinutes } from './timer'
import { KIND_NAMES, MAX_MINUTES, NOTE_MAX_CHARS, type FocusKind, type LocalSession } from './types'

const PAGE_SIZE = 30
const RING_RADIUS = 47
const RING_LENGTH = 2 * Math.PI * RING_RADIUS
const KINDS = (['focus', 'short', 'long'] as const).map((value) => ({
  value,
  label: KIND_NAMES[value],
}))

function Ring({ part, isBreathing }: { part: number; isBreathing: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden
      className={`absolute inset-0 -rotate-90 ${isBreathing ? 'opacity-50' : ''}`}
    >
      <circle cx="50" cy="50" r={RING_RADIUS} fill="none" stroke="var(--line)" strokeWidth="1.5" />
      <circle
        cx="50"
        cy="50"
        r={RING_RADIUS}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - part)}
      />
    </svg>
  )
}

function Timer() {
  const focus = useFocus()
  const { running, justFinished } = focus
  const [picked, setPicked] = useState<FocusKind>(justFinished === 'focus' ? 'short' : 'focus')
  const isPaused = running?.pausedAtMs != null
  const secondsShown = running ? focus.remainingS : focus.minutes[picked] * 60
  const clock = formatClock(secondsShown)

  useEffect(() => {
    if (!running) return
    const before = document.title
    document.title = `${clock} ${KIND_NAMES[running.kind]}`
    return () => {
      document.title = before
    }
  }, [running, clock])

  return (
    <section aria-label="Timer" className="flex flex-col items-center">
      <div className={`w-full max-w-sm ${running ? 'invisible' : ''}`}>
        <Segmented label="Session" options={KINDS} value={picked} onChange={setPicked} />
      </div>
      <div className="relative my-8 grid aspect-square w-[min(20rem,78vw)] place-items-center">
        <Ring part={running ? focus.remainingS / running.plannedS : 1} isBreathing={isPaused} />
        <div className="text-center">
          <p
            role="timer"
            className="text-[clamp(4.5rem,21vw,5.75rem)] leading-none font-bold tracking-[-0.04em]"
          >
            {clock}
          </p>
          <p aria-live="polite" className="mt-2 h-6 text-muted">
            {running
              ? isPaused
                ? 'Paused'
                : KIND_NAMES[running.kind]
              : justFinished
                ? `${KIND_NAMES[justFinished]} done. Nice.`
                : ''}
          </p>
        </div>
      </div>
      <div className="flex gap-3">
        {!running && (
          <Button className="min-h-14 px-12 text-lg" onClick={() => focus.start(picked)}>
            Start
          </Button>
        )}
        {running && (
          <>
            <Button
              className="min-h-14 w-36 text-lg"
              onClick={isPaused ? focus.resume : focus.pause}
            >
              {isPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button kind="quiet" className="min-h-14 px-7" onClick={focus.finish}>
              End
            </Button>
          </>
        )}
      </div>
    </section>
  )
}

const timeOfDay = (ms: number) =>
  new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function Entry({ session, isNew }: { session: LocalSession; isNew: boolean }) {
  const { setNote } = useFocus()
  const [hasEdited, setHasEdited] = useState(false)
  const isEarly = session.actualS < session.plannedS
  const noteRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (isNew) noteRef.current?.focus({ preventScroll: true })
  }, [isNew])
  return (
    <li className="flex gap-4 border-b border-line py-3">
      <div className="w-20 shrink-0 pt-2">
        <p className="font-semibold">{formatMinutes(session.actualS)}</p>
        <p className="text-sm text-muted">{timeOfDay(session.startedAtMs)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <textarea
          ref={noteRef}
          rows={1}
          maxLength={NOTE_MAX_CHARS}
          aria-label={`Note for ${timeOfDay(session.startedAtMs)}`}
          placeholder={
            session.kind === 'focus' ? 'What did you work on?' : KIND_NAMES[session.kind]
          }
          value={session.note}
          onChange={(event) => {
            setHasEdited(true)
            setNote(session.clientId, event.target.value)
          }}
          className="block field-sizing-content w-full resize-none rounded-xl border border-transparent bg-transparent px-3 py-2 placeholder:text-muted hover:bg-soft focus:border-accent focus:bg-soft focus:outline-none"
        />
        <p className="flex h-5 gap-3 px-3 text-xs text-muted">
          {isEarly && <span>Ended early</span>}
          {hasEdited && (
            <span aria-live="polite">{session.isDirty ? 'Saved on this device' : 'Saved'}</span>
          )}
        </p>
      </div>
    </li>
  )
}

const dayName = (ms: number, nowMs: number) => {
  const day = new Date(ms).toDateString()
  if (day === new Date(nowMs).toDateString()) return 'Today'
  if (day === new Date(nowMs - 24 * 3600 * 1000).toDateString()) return 'Yesterday'
  return new Date(ms).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
}

function Log() {
  const { sessions, isLoaded, hasOlder, loadOlder, justFinished } = useFocus()
  const [count, setCount] = useState(PAGE_SIZE)
  const [openedAtMs] = useState(() => Date.now())
  const endRef = useRef<HTMLDivElement>(null)
  const isMoreLocal = count < sessions.length
  const hasMore = isMoreLocal || hasOlder

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        if (isMoreLocal) setCount((current) => current + PAGE_SIZE)
        else void loadOlder().then(() => setCount((current) => current + PAGE_SIZE))
      },
      { rootMargin: '400px' },
    )
    observer.observe(endRef.current!)
    return () => observer.disconnect()
  }, [isMoreLocal, loadOlder])

  const days = groupByDay(sessions.slice(0, count))
  return (
    <section aria-label="Log" className="mt-16">
      {isLoaded && sessions.length === 0 && (
        <p className="border-t border-line pt-8 text-center text-muted">
          Finished sessions land here, each with room for a note.
        </p>
      )}
      {days.map((day) => (
        <div key={day.key} className="mb-8">
          <h2 className="sticky top-(--top) z-10 flex items-baseline justify-between border-b border-line bg-page py-3 font-bold">
            {dayName(day.startedAtMs, openedAtMs)}
            <span className="font-semibold text-accent">{formatMinutes(day.focusS)}</span>
          </h2>
          <ul>
            {day.sessions.map((session) => (
              <Entry
                key={session.clientId}
                session={session}
                isNew={justFinished !== null && session === sessions[0]}
              />
            ))}
          </ul>
        </div>
      ))}
      <div ref={endRef} className="h-8 text-center text-sm text-muted">
        {hasMore && sessions.length > 0 ? 'Loading older sessions' : ''}
      </div>
    </section>
  )
}

function Settings({ onClose }: { onClose: () => void }) {
  const { minutes, setMinutes, options, setOptions } = useFocus()
  const [isBlocked, setIsBlocked] = useState(false)
  const setNotification = async (isOn: boolean) => {
    if (!isOn) return setOptions({ ...options, hasNotification: false })
    const answer = 'Notification' in window ? await Notification.requestPermission() : 'denied'
    setIsBlocked(answer !== 'granted')
    setOptions({ ...options, hasNotification: answer === 'granted' })
  }
  return (
    <Sheet title="Timer settings" onClose={onClose}>
      <div className="mb-6 grid grid-cols-3 gap-3">
        {KINDS.map(({ value, label }) => (
          <label key={value} className="text-sm font-semibold">
            {label}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_MINUTES}
              defaultValue={minutes[value]}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (Number.isInteger(next) && next >= 1 && next <= MAX_MINUTES)
                  setMinutes({ ...minutes, [value]: next })
              }}
              className={`${FIELD} mt-1 font-semibold`}
            />
            <span className="font-normal text-muted">minutes</span>
          </label>
        ))}
      </div>
      <div className="space-y-4">
        <Toggle
          label="Sound"
          hint="Three soft bells at the end"
          isOn={options.hasSound}
          onChange={(hasSound) => setOptions({ ...options, hasSound })}
        />
        <Toggle
          label="Keep the screen on"
          hint="Only while the timer runs"
          isOn={options.isScreenKeptOn}
          onChange={(isScreenKeptOn) => setOptions({ ...options, isScreenKeptOn })}
        />
        <Toggle
          label="Notify me"
          hint={
            isBlocked
              ? 'Your browser is blocking notifications for this site.'
              : 'When a session ends and this page is not in front'
          }
          isOn={options.hasNotification}
          onChange={(isOn) => void setNotification(isOn)}
        />
      </div>
    </Sheet>
  )
}

export default function FocusPage() {
  const { todayS } = useFocus()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
      <PageTitle title="Focus">
        <span className="flex items-center gap-1">
          {todayS > 0 && <span className="text-muted">{formatMinutes(todayS)} today</span>}
          <IconButton icon="settings" label="Timer settings" onClick={() => setIsOpen(true)} />
        </span>
      </PageTitle>
      <Timer />
      <Log />
      {isOpen && <Settings onClose={() => setIsOpen(false)} />}
    </div>
  )
}
