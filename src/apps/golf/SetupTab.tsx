import type { ReactNode } from 'react'
import { flagstickResult, snakeResult } from '../../../shared/golf/engine'
import {
  emptyHole,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_WOLF_PLAYERS,
  type GolfRound,
  type GolfSettings,
  type Holder,
  type WolfPoints,
} from '../../../shared/golf/types'
import { formatCents } from '../../../shared/money'
import { CountField, MoneyField, Stepper } from '../../design/fields'
import { Button, FIELD, Icon, IconButton, Segmented, Toggle } from '../../design/ui'
import { newGolfPlayer } from './saved-round'

export interface RoundEditor {
  round: GolfRound
  setRound: (update: (round: GolfRound) => GolfRound) => void
  setSettings: (change: Partial<GolfSettings>) => void
  /** Makes a change that can be taken back */
  changeWithUndo: (message: string, update: (round: GolfRound) => GolfRound) => void
}

function Players({ round, setRound, changeWithUndo }: RoundEditor) {
  const { players } = round
  const moveUp = (index: number) =>
    setRound((current) => {
      const next = [...current.players]
      ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
      return { ...current, players: next }
    })
  return (
    <section aria-label="Players">
      <h2 className="text-xl font-bold tracking-tight">Players</h2>
      <p className="mb-2 text-[15px] text-muted">In tee order. The wolf rotates down this list.</p>
      <ol>
        {players.map((player, index) => (
          <li key={player.id} className="flex items-center gap-2 border-b border-line py-1.5">
            <span className="w-5 text-muted">{index + 1}</span>
            <input
              aria-label={`Player ${index + 1} name`}
              value={player.name}
              maxLength={24}
              onFocus={(event) => event.target.select()}
              onChange={(event) =>
                setRound((current) => ({
                  ...current,
                  players: current.players.map((p) =>
                    p.id === player.id ? { ...p, name: event.target.value } : p,
                  ),
                }))
              }
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-1 text-lg font-semibold focus:outline-2 focus:outline-accent"
            />
            {index > 0 && (
              <IconButton
                icon="chevron"
                label={`Move ${player.name} up`}
                className="-rotate-90"
                onClick={() => moveUp(index)}
              />
            )}
            {players.length > MIN_PLAYERS && (
              <IconButton
                icon="close"
                label={`Remove ${player.name}`}
                onClick={() =>
                  changeWithUndo(`Removed ${player.name}`, (current) => ({
                    ...current,
                    players: current.players.filter((p) => p.id !== player.id),
                  }))
                }
              />
            )}
          </li>
        ))}
      </ol>
      {players.length < MAX_PLAYERS && (
        <Button
          kind="plain"
          className="mt-1 -ml-3 px-3"
          onClick={() =>
            setRound((current) => ({
              ...current,
              players: [...current.players, newGolfPlayer(current.players.length + 1)],
            }))
          }
        >
          <Icon name="plus" size={18} />
          Add a player
        </Button>
      )}
    </section>
  )
}

const POINT_LABELS: readonly { key: keyof WolfPoints; label: string }[] = [
  { key: 'teamWin', label: 'Wolf and partner win' },
  { key: 'teamLoss', label: 'Others beat them' },
  { key: 'loneWin', label: 'Lone wolf wins' },
  { key: 'loneLoss', label: 'Others beat a lone wolf' },
  { key: 'blindWin', label: 'Blind wolf wins' },
  { key: 'blindLoss', label: 'Others beat a blind wolf' },
  { key: 'tie', label: 'Tied hole' },
]
const MAX_POINTS = 50

function WolfSettings({ round, setSettings }: RoundEditor) {
  const { wolf } = round.settings
  return (
    <>
      <p className="mb-2 font-semibold">Points, for each player on the winning side</p>
      <ul className="mb-5">
        {POINT_LABELS.map(({ key, label }) => (
          <li key={key} className="flex items-center justify-between gap-3 py-1">
            <span className="text-[15px]">{label}</span>
            <Stepper
              label={label}
              value={wolf.points[key]}
              start={0}
              max={MAX_POINTS}
              onChange={(value) =>
                setSettings({ wolf: { ...wolf, points: { ...wolf.points, [key]: value ?? 0 } } })
              }
            />
          </li>
        ))}
      </ul>
      <p className="mb-2 font-semibold">Wolf on the leftover last holes</p>
      <Segmented
        label="Wolf on the leftover last holes"
        options={[
          { value: 'rotate', label: 'Keep rotating' },
          { value: 'trailing', label: 'Player in last' },
        ]}
        value={wolf.lastHoles}
        onChange={(lastHoles) => setSettings({ wolf: { ...wolf, lastHoles } })}
      />
    </>
  )
}

function HolderSelect({
  label,
  round,
  holder,
  autoName,
  onChange,
}: {
  label: string
  round: GolfRound
  holder: Holder
  autoName: string | null
  onChange: (holder: Holder) => void
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <select
        value={holder}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD} font-semibold`}
      >
        <option value="auto">
          {autoName ? `${autoName} (last one logged)` : 'Last one logged'}
        </option>
        {round.players.map((player) => (
          <option key={player.id} value={player.id}>
            {player.name}
          </option>
        ))}
        <option value="nobody">Nobody</option>
      </select>
    </label>
  )
}

function ExtraCount({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px]">{label}</span>
      <Stepper
        label={label}
        value={value}
        start={0}
        max={99}
        onChange={(next) => onChange(next ?? 0)}
      />
    </div>
  )
}

function nameOf(round: GolfRound, id: string | null): string | null {
  return round.players.find((player) => player.id === id)?.name ?? null
}

function SnakeSettings({ round, setSettings }: RoundEditor) {
  const { snake } = round.settings
  const set = (change: Partial<typeof snake>) => setSettings({ snake: { ...snake, ...change } })
  const autoHolder = snakeResult({
    ...round,
    settings: { ...round.settings, snake: { ...snake, holder: 'auto' } },
  }).holderId
  const { potCents } = snakeResult(round)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <MoneyField
          label="Each 3-putt adds"
          cents={snake.penaltyCents}
          onChange={(penaltyCents) => set({ penaltyCents })}
        />
        <HolderSelect
          label="Who holds the snake"
          round={round}
          holder={snake.holder}
          autoName={nameOf(round, autoHolder)}
          onChange={(holder) => set({ holder })}
        />
      </div>
      <ExtraCount
        label="3-putts not logged on a hole"
        value={snake.extraCount}
        onChange={(extraCount) => set({ extraCount })}
      />
      <Toggle
        label="Pay to the exact cent"
        hint="Off rounds each share down to a whole dollar"
        isOn={snake.isExact}
        onChange={(isExact) => set({ isExact })}
      />
      <p className="font-semibold text-accent">Pot: {formatCents(potCents)}</p>
    </div>
  )
}

function FlagstickSettings({ round, setSettings }: RoundEditor) {
  const { flagstick } = round.settings
  const set = (change: Partial<typeof flagstick>) =>
    setSettings({ flagstick: { ...flagstick, ...change } })
  const autoHolder = flagstickResult({
    ...round,
    settings: { ...round.settings, flagstick: { ...flagstick, holder: 'auto' } },
  }).holderId
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <MoneyField
          label="Each flagstick adds"
          cents={flagstick.unitCents}
          onChange={(unitCents) => set({ unitCents })}
        />
        <HolderSelect
          label="Who has the pot"
          round={round}
          holder={flagstick.holder}
          autoName={nameOf(round, autoHolder)}
          onChange={(holder) => set({ holder })}
        />
      </div>
      <div>
        <Segmented
          label="Who pays into the pot"
          options={[
            { value: 'split', label: 'Split' },
            { value: 'everyone', label: 'Everyone pays' },
          ]}
          value={flagstick.funding}
          onChange={(funding) => set({ funding })}
        />
        <p className="mt-2 text-sm text-muted">
          {flagstick.funding === 'split'
            ? `Each flagstick adds ${formatCents(flagstick.unitCents)}, shared by all players.`
            : `Each flagstick, every player puts in ${formatCents(flagstick.unitCents)}.`}
        </p>
      </div>
      <ExtraCount
        label="Flagsticks not logged on a hole"
        value={flagstick.extraCount}
        onChange={(extraCount) => set({ extraCount })}
      />
      <p className="font-semibold text-accent">
        Pot: {formatCents(flagstickResult(round).potCents)}
      </p>
    </div>
  )
}

function GameSection({
  label,
  hint,
  isOn,
  onChange,
  children,
}: {
  label: string
  hint: string
  isOn: boolean
  onChange: (isOn: boolean) => void
  children?: ReactNode
}) {
  return (
    <div className="border-b border-line py-4">
      <Toggle label={label} hint={hint} isOn={isOn} onChange={onChange} />
      {isOn && children && <div className="animate-fade pt-5">{children}</div>}
    </div>
  )
}

function Games(editor: RoundEditor) {
  const { round, setSettings } = editor
  const { wolf, skins, snake, flagstick, unitCents } = round.settings
  const isHoles = round.mode === 'holes'
  return (
    <section aria-label="Games" className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-bold tracking-tight">Games</h2>
        <div className="w-36">
          <MoneyField
            label="A point or skin is"
            cents={unitCents}
            onChange={(cents) => setSettings({ unitCents: cents })}
          />
        </div>
      </div>
      <GameSection
        label="Wolf"
        hint={
          round.players.length < MIN_WOLF_PLAYERS
            ? 'Needs at least 3 players'
            : 'Points above the group average win money'
        }
        isOn={wolf.isOn}
        onChange={(isOn) => setSettings({ wolf: { ...wolf, isOn } })}
      >
        {isHoles && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">
              Team win {wolf.points.teamWin}, lone {wolf.points.loneWin}, blind{' '}
              {wolf.points.blindWin}. Change points
            </summary>
            <div className="pt-3">
              <WolfSettings {...editor} />
            </div>
          </details>
        )}
      </GameSection>
      <GameSection
        label="Skins"
        hint="Lowest score alone on a hole. Everyone else pays"
        isOn={skins.isOn}
        onChange={(isOn) => setSettings({ skins: { ...skins, isOn } })}
      >
        {isHoles && (
          <div className="space-y-4">
            <Segmented
              label="How skins are counted"
              options={[
                { value: 'strokes', label: 'From scores' },
                { value: 'manual', label: 'By hand' },
              ]}
              value={skins.source}
              onChange={(source) => setSettings({ skins: { ...skins, source } })}
            />
            {skins.source === 'strokes' && (
              <Toggle
                label="Ties carry over"
                hint="The next skin is worth one more"
                isOn={skins.isCarryover}
                onChange={(isCarryover) => setSettings({ skins: { ...skins, isCarryover } })}
              />
            )}
          </div>
        )}
      </GameSection>
      <GameSection
        label="Snake"
        hint="Last player to 3-putt pays the pot"
        isOn={snake.isOn}
        onChange={(isOn) => setSettings({ snake: { ...snake, isOn } })}
      >
        <SnakeSettings {...editor} />
      </GameSection>
      <GameSection
        label="Flagstick"
        hint="First shot onto the green lands within a flagstick of the hole. Last to do it wins the pot"
        isOn={flagstick.isOn}
        onChange={(isOn) => setSettings({ flagstick: { ...flagstick, isOn } })}
      >
        <FlagstickSettings {...editor} />
      </GameSection>
    </section>
  )
}

export function SetupTab(editor: RoundEditor) {
  const { round, setRound } = editor
  const setHoleCount = (count: '9' | '18') =>
    editor.changeWithUndo(`Now ${count} holes`, (current) => ({
      ...current,
      holes: Array.from(
        { length: Number(count) },
        (_, index) => current.holes[index] ?? emptyHole(index + 1),
      ),
    }))
  return (
    <>
      <Players {...editor} />
      <Games {...editor} />
      <section aria-label="Scoring" className="mt-10 space-y-3">
        <h2 className="text-xl font-bold tracking-tight">Keeping score</h2>
        <Segmented
          label="Keeping score"
          options={[
            { value: 'holes', label: 'Hole by hole' },
            { value: 'totals', label: 'Just totals' },
          ]}
          value={round.mode}
          onChange={(mode) => setRound((current) => ({ ...current, mode }))}
        />
        {round.mode === 'holes' && (
          <Segmented
            label="Number of holes"
            options={[
              { value: '9', label: '9 holes' },
              { value: '18', label: '18 holes' },
            ]}
            value={round.holes.length === 9 ? '9' : '18'}
            onChange={setHoleCount}
          />
        )}
      </section>
    </>
  )
}

/** The original app's quick way: each player's points and skins for the whole round. */
export function TotalsTab({ round, setRound }: RoundEditor) {
  const { wolf, skins } = round.settings
  const set = (id: string, change: Partial<{ wolfPoints: number; skins: number }>) =>
    setRound((current) => ({
      ...current,
      totals: {
        ...current.totals,
        [id]: { ...(current.totals[id] ?? { wolfPoints: 0, skins: 0 }), ...change },
      },
    }))
  const cell = `${FIELD} text-center text-lg font-bold`
  if (!wolf.isOn && !skins.isOn)
    return <p className="text-muted">Turn on Wolf or Skins in Setup to enter totals.</p>
  return (
    <table className="w-full">
      <thead>
        <tr className="text-sm text-muted">
          <th className="pb-2 text-left font-semibold">Player</th>
          {wolf.isOn && <th className="w-28 pb-2 font-semibold">Wolf points</th>}
          {skins.isOn && <th className="w-28 pb-2 font-semibold">Skins</th>}
        </tr>
      </thead>
      <tbody>
        {round.players.map((player) => (
          <tr key={player.id}>
            <th className="max-w-0 truncate py-1.5 pr-3 text-left text-lg font-semibold">
              {player.name}
            </th>
            {wolf.isOn && (
              <td className="p-1">
                <CountField
                  label={`${player.name} wolf points`}
                  max={999}
                  placeholder="0"
                  value={round.totals[player.id]?.wolfPoints ?? null}
                  onChange={(value) => set(player.id, { wolfPoints: value ?? 0 })}
                  className={cell}
                />
              </td>
            )}
            {skins.isOn && (
              <td className="p-1">
                <CountField
                  label={`${player.name} skins`}
                  max={99}
                  placeholder="0"
                  value={round.totals[player.id]?.skins ?? null}
                  onChange={(value) => set(player.id, { skins: value ?? 0 })}
                  className={cell}
                />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
