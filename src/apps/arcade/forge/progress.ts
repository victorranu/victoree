import type { ForgeEvent, ForgeStage } from '../../../../shared/forge'

/** How far along a build is, from the events the server streams. */
export interface Progress {
  startedAtMs: number
  stage: ForgeStage
  title: string | null
  lines: number
}

export const startProgress = (): Progress => ({
  startedAtMs: Date.now(),
  stage: 'read',
  title: null,
  lines: 0,
})

export function advanceProgress(previous: Progress, update: ForgeEvent): Progress {
  if (update.type === 'progress') return { ...previous, lines: update.lines }
  if (update.type !== 'stage') return previous
  return {
    ...previous,
    stage: update.stage,
    title: update.title ?? previous.title,
    lines: update.stage === 'build' ? 0 : previous.lines,
  }
}
