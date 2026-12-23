import type { GameDefinition } from './games/types'

export function formatScore(definition: GameDefinition, score: number): string {
  return definition.scoring.primary.format(score)
}

/** Something people say out loud: "12 cells", "41.3s". */
export function formatTiebreak(definition: GameDefinition, tiebreak: number | null): string | null {
  const spec = definition.scoring.tiebreak
  return spec && tiebreak !== null ? `off by ${spec.format(tiebreak)}` : null
}

/** Phones have no arrow keys, so touch screens get their own wording. */
export function instructionsFor(definition: GameDefinition, isTouch: boolean): string {
  if (definition.id === 'lithium-plating' && isTouch) {
    return 'Swipe to move, tap to rotate, swipe far down to drop.'
  }
  return definition.instructions
}
