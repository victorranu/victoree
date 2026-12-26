import type { ForgeStage } from '../../../../shared/forge'
import { useNow } from '../../../design/useNow'
import { Icon } from '../../../design/ui'
import type { Progress } from './progress'

const STAGES: readonly ForgeStage[] = ['read', 'build', 'check']

function stageLabel(stage: ForgeStage, progress: Progress, subject: 'idea' | 'change'): string {
  if (stage === 'read')
    return progress.title ? `Planned “${progress.title}”` : `Reading your ${subject}`
  if (stage === 'check') return 'Checking that it is safe to play'
  return progress.lines > 0
    ? `Writing the game, ${progress.lines} lines so far`
    : 'Writing the game'
}

/** Real steps with real numbers, straight from the server. */
export function BuildProgress({
  progress,
  subject,
}: {
  progress: Progress
  subject: 'idea' | 'change'
}) {
  const now = useNow(1000)
  const current = STAGES.indexOf(progress.stage)
  return (
    <div className="animate-rise rounded-3xl bg-soft p-6" role="status">
      <ol className="space-y-4">
        {STAGES.map((stage, index) => (
          <li
            key={stage}
            className={`flex items-center gap-3 ${index > current ? 'text-muted' : 'font-semibold'}`}
          >
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full ${index < current ? 'bg-accent text-on-accent' : index === current ? 'animate-pulse border-2 border-accent' : 'border-2 border-line'}`}
            >
              {index < current && <Icon name="check" size={16} />}
            </span>
            {stageLabel(stage, progress, subject)}
          </li>
        ))}
      </ol>
      <p aria-hidden className="mt-5 text-sm text-muted">
        {Math.max(0, Math.round((now - progress.startedAtMs) / 1000))} seconds. Most games take
        about a minute.
      </p>
    </div>
  )
}
