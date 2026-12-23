import { useEffect, useState } from 'react'
import type { GolfRound } from '../../../shared/golf/types'
import { useStored } from '../../design/storage'
import { Button, IconButton, PageTitle, Segmented } from '../../design/ui'
import { useUndo } from '../../design/useUndo'
import { HolesTab } from './HolesTab'
import { PayoutTab } from './PayoutTab'
import { isGolfRound, newRound, rememberSettings, ROUND_KEY } from './saved-round'
import { ScanSheet } from './ScanSheet'
import { SetupTab, TotalsTab, type RoundEditor } from './SetupTab'

type Tab = 'setup' | 'score' | 'payout'

const hasScores = (round: GolfRound) =>
  round.mode === 'totals' || round.holes.some((hole) => Object.keys(hole.strokes).length > 0)

export default function GolfPage() {
  const [round, setRound] = useStored(ROUND_KEY, isGolfRound, () => newRound())
  const [tab, setTab] = useState<Tab>(() => (hasScores(round) ? 'score' : 'setup'))
  const [isScanning, setIsScanning] = useState(false)
  const { offerUndo, toast } = useUndo(setRound)
  useEffect(() => rememberSettings(round.settings), [round.settings])

  const editor: RoundEditor = {
    round,
    setRound,
    setSettings: (change) =>
      setRound((current) => ({ ...current, settings: { ...current.settings, ...change } })),
    changeWithUndo: (message, update) => {
      offerUndo(message, round)
      setRound(update)
    },
  }
  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 sm:px-6">
      <PageTitle title="Golf">
        <span className="flex items-center gap-1">
          <IconButton icon="camera" label="Scan a scorecard" onClick={() => setIsScanning(true)} />
          <Button
            kind="quiet"
            onClick={() => {
              editor.changeWithUndo('Started a new round', newRound)
              setTab('setup')
            }}
          >
            New round
          </Button>
        </span>
      </PageTitle>
      <div className="sticky top-(--top) z-20 -mx-4 mb-6 bg-page px-4 py-2">
        <Segmented
          label="Golf round"
          options={[
            { value: 'setup', label: 'Setup' },
            { value: 'score', label: round.mode === 'holes' ? 'Holes' : 'Totals' },
            { value: 'payout', label: 'Payout' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'setup' && (
        <>
          <SetupTab {...editor} />
          <Button className="mt-10 min-h-14 w-full text-lg" onClick={() => setTab('score')}>
            {round.mode === 'totals'
              ? 'Enter totals'
              : hasScores(round)
                ? 'Back to scoring'
                : 'Start scoring'}
          </Button>
        </>
      )}
      {tab === 'score' &&
        (round.mode === 'holes' ? (
          <HolesTab key={round.id} {...editor} />
        ) : (
          <TotalsTab {...editor} />
        ))}
      {tab === 'payout' && <PayoutTab round={round} />}
      {isScanning && (
        <ScanSheet
          round={round}
          onClose={() => setIsScanning(false)}
          onApply={(next) => {
            editor.changeWithUndo('Added the scanned scores', () => next)
            setIsScanning(false)
            setTab('score')
          }}
        />
      )}
      {toast}
    </div>
  )
}
