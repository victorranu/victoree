import { useState } from 'react'
import {
  flagstickResult,
  skinsByHole,
  snakeResult,
  withPutts,
  wolfByHole,
  type WolfHoleResult,
} from '../../../shared/golf/engine'
import { MAX_STROKES } from '../../../shared/golf/scan'
import {
  MIN_WOLF_PLAYERS,
  type GolfHole,
  type GolfRound,
  type WolfHole,
  type WolfOutcome,
} from '../../../shared/golf/types'
import { formatCents } from '../../../shared/money'
import { Chip, Stepper } from '../../design/fields'
import { Button, IconButton, Segmented } from '../../design/ui'
import { Scorecard } from './Scorecard'
import { currentHoleIndex } from './saved-round'
import type { RoundEditor } from './SetupTab'

const MAX_PUTTS = 9
const PARS = (['3', '4', '5'] as const).map((value) => ({ value, label: `Par ${value}` }))

interface HoleProps {
  round: GolfRound
  hole: GolfHole
  setHole: (update: (hole: GolfHole) => GolfHole) => void
}

const toggled = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id]

const nameOf = (round: GolfRound, id: string | null | undefined) =>
  round.players.find((player) => player.id === id)?.name ?? ''

function Scores({ round, hole, setHole, showPutts }: HoleProps & { showPutts: boolean }) {
  return (
    <ul aria-label="Scores">
      {round.players.map((player) => (
        <li
          key={player.id}
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line py-2.5"
        >
          <span className="min-w-20 flex-1 truncate text-lg font-semibold">{player.name}</span>
          <Stepper
            label={`${player.name} strokes`}
            value={hole.strokes[player.id] ?? null}
            start={hole.par}
            min={1}
            max={MAX_STROKES}
            onChange={(value) =>
              setHole((current) => {
                const strokes = { ...current.strokes }
                if (value === null) delete strokes[player.id]
                else strokes[player.id] = value
                return { ...current, strokes }
              })
            }
          />
          {showPutts && (
            <span className="flex basis-full items-center justify-end gap-3 text-[15px] text-muted">
              Putts
              <Stepper
                label={`${player.name} putts`}
                value={hole.putts[player.id] ?? null}
                start={2}
                max={MAX_PUTTS}
                onChange={(value) => setHole((current) => withPutts(current, player.id, value))}
              />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

const OUTCOMES: readonly { value: WolfOutcome | 'scores'; label: string }[] = [
  { value: 'scores', label: 'From scores' },
  { value: 'wolf', label: 'Wolf' },
  { value: 'field', label: 'Others' },
  { value: 'tie', label: 'Tie' },
]

function wolfSummary(round: GolfRound, result: WolfHoleResult, wolf: WolfHole): string {
  if (!wolf.choice) return 'Pick a partner, or go it alone.'
  if (!result.outcome) return 'Waiting for everyone’s score.'
  if (result.outcome === 'tie') return 'Tied hole.'
  const winners = round.players.filter((player) => result.points[player.id] > 0)
  if (winners.length === 0) return 'No points on this hole.'
  return `${winners.map((player) => player.name).join(' and ')} +${result.points[winners[0].id]}${winners.length > 1 ? ' each' : ''}`
}

function Wolf({ round, hole, setHole, result }: HoleProps & { result: WolfHoleResult }) {
  const { wolf } = hole
  const setWolf = (change: WolfHole) =>
    setHole((current) => ({ ...current, wolf: { ...current.wolf, ...change } }))
  if (hole.wolfPoints) {
    return (
      <section aria-label="Wolf" className="mt-8">
        <h3 className="text-lg font-bold">Wolf</h3>
        <p className="text-muted">
          Points from the scanned card:{' '}
          {round.players.map((p) => `${p.name} ${hole.wolfPoints?.[p.id] ?? 0}`).join(', ')}.
        </p>
        <Button
          kind="plain"
          className="-ml-3 px-3"
          onClick={() => setHole((current) => ({ ...current, wolfPoints: undefined }))}
        >
          Work it out here instead
        </Button>
      </section>
    )
  }
  return (
    <section aria-label="Wolf" className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold">Wolf</h3>
        <select
          aria-label="Who is the wolf"
          value={result.wolfId}
          onChange={(event) =>
            setWolf({ wolfId: event.target.value, partnerId: undefined, choice: undefined })
          }
          className="min-h-11 rounded-full bg-soft px-4 font-semibold"
        >
          {round.players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        {round.players
          .filter((player) => player.id !== result.wolfId)
          .map((player) => (
            <Chip
              key={player.id}
              isOn={wolf.choice === 'partner' && wolf.partnerId === player.id}
              onClick={() => setWolf({ choice: 'partner', partnerId: player.id })}
            >
              With {player.name}
            </Chip>
          ))}
        <Chip
          isOn={wolf.choice === 'lone'}
          onClick={() => setWolf({ choice: 'lone', partnerId: undefined })}
        >
          Lone wolf
        </Chip>
        <Chip
          isOn={wolf.choice === 'blind'}
          onClick={() => setWolf({ choice: 'blind', partnerId: undefined })}
        >
          Blind wolf
        </Chip>
      </div>
      {wolf.choice && (
        <div className="mt-4 animate-fade">
          <p className="mb-2 text-sm font-semibold">Who won the hole</p>
          <Segmented
            label="Who won the hole"
            options={OUTCOMES}
            value={wolf.outcome ?? 'scores'}
            onChange={(value) => setWolf({ outcome: value === 'scores' ? undefined : value })}
          />
        </div>
      )}
      <p aria-live="polite" className="mt-3 font-semibold text-accent">
        {wolfSummary(round, result, wolf)}
      </p>
    </section>
  )
}

function WhoDidIt({
  title,
  status,
  round,
  ids,
  onToggle,
}: {
  title: string
  status: string
  round: GolfRound
  ids: readonly string[]
  onToggle: (id: string) => void
}) {
  return (
    <section aria-label={title} className="mt-8">
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mb-3 text-muted">{status}</p>
      <div className="flex flex-wrap gap-2">
        {round.players.map((player) => (
          <Chip key={player.id} isOn={ids.includes(player.id)} onClick={() => onToggle(player.id)}>
            {player.name}
          </Chip>
        ))}
      </div>
    </section>
  )
}

function SkinLine({ round, hole, setHole, index }: HoleProps & { index: number }) {
  if (round.settings.skins.source === 'manual') {
    return (
      <WhoDidIt
        title="Skin"
        status="Who won it, if anyone?"
        round={round}
        ids={hole.skinId ? [hole.skinId] : []}
        onToggle={(id) =>
          setHole((current) => ({ ...current, skinId: current.skinId === id ? undefined : id }))
        }
      />
    )
  }
  const skin = skinsByHole(round)[index]
  if (!skin) return null
  return (
    <p className="mt-4 font-semibold text-accent">
      Skin to {nameOf(round, skin.id)}
      {skin.count > 1 && `, worth ${skin.count}`}
    </p>
  )
}

export function HolesTab({ round, setRound }: RoundEditor) {
  const [index, setIndex] = useState(() => currentHoleIndex(round))
  const [view, setView] = useState<'hole' | 'card'>('hole')
  const [showPutts, setShowPutts] = useState(false)
  const safeIndex = Math.min(index, round.holes.length - 1)
  const hole = round.holes[safeIndex]
  const { wolf, skins, snake, flagstick } = round.settings
  const setHole = (update: (hole: GolfHole) => GolfHole) =>
    setRound((current) => ({
      ...current,
      holes: current.holes.map((h, i) => (i === safeIndex ? update(h) : h)),
    }))
  const props = { round, hole, setHole }
  const isLast = safeIndex === round.holes.length - 1

  if (view === 'card') {
    return (
      <Scorecard
        round={round}
        onOpenHole={(next) => {
          setIndex(next)
          setView('hole')
        }}
      />
    )
  }
  const snakeNow = snakeResult(round)
  const flagNow = flagstickResult(round)
  return (
    <>
      <div className="flex items-center justify-between">
        <IconButton
          icon="chevron"
          label="Previous hole"
          className="rotate-180"
          disabled={safeIndex === 0}
          onClick={() => setIndex(safeIndex - 1)}
        />
        <h2 className="text-5xl font-bold tracking-tight">
          <span className="text-2xl text-muted">Hole </span>
          {hole.number}
        </h2>
        <IconButton
          icon="chevron"
          label="Next hole"
          disabled={isLast}
          onClick={() => setIndex(safeIndex + 1)}
        />
      </div>
      <div className="mx-auto mt-4 mb-3 max-w-xs">
        <Segmented
          label="Par"
          options={PARS}
          value={String(hole.par) as '3' | '4' | '5'}
          onChange={(par) => setHole((current) => ({ ...current, par: Number(par) }))}
        />
      </div>
      <Scores {...props} showPutts={showPutts} />
      <Button kind="plain" className="mt-1 -ml-3 px-3" onClick={() => setShowPutts(!showPutts)}>
        {showPutts ? 'Hide putts' : 'Add putts'}
      </Button>
      {skins.isOn && <SkinLine {...props} index={safeIndex} />}
      {wolf.isOn && round.players.length >= MIN_WOLF_PLAYERS && (
        <Wolf {...props} result={wolfByHole(round)[safeIndex]} />
      )}
      {snake.isOn && (
        <WhoDidIt
          title="3-putts"
          status={
            snakeNow.holderId
              ? `${nameOf(round, snakeNow.holderId)} holds the snake. Pot ${formatCents(snakeNow.potCents)}.`
              : 'Nobody holds the snake yet.'
          }
          round={round}
          ids={hole.threePutts}
          onToggle={(id) =>
            setHole((current) => ({ ...current, threePutts: toggled(current.threePutts, id) }))
          }
        />
      )}
      {flagstick.isOn && (
        <WhoDidIt
          title="Flagstick"
          status={
            flagNow.holderId
              ? `${nameOf(round, flagNow.holderId)} has the pot, ${formatCents(flagNow.potCents)}.`
              : 'Nobody has earned one yet.'
          }
          round={round}
          ids={hole.flagsticks}
          onToggle={(id) =>
            setHole((current) => ({ ...current, flagsticks: toggled(current.flagsticks, id) }))
          }
        />
      )}
      <div className="mt-10 grid grid-cols-2 gap-3">
        <Button kind="quiet" className="min-h-12" onClick={() => setView('card')}>
          Whole card
        </Button>
        <Button
          className="min-h-12"
          disabled={isLast}
          onClick={() => {
            setIndex(safeIndex + 1)
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          {isLast ? 'Last hole' : `Hole ${hole.number + 1}`}
        </Button>
      </div>
    </>
  )
}
