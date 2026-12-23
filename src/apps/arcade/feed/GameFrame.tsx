// Ported from world-circuit @ 9363033, src/feed/GameFrame.tsx (DEC-011). Same rules: only the game
// on screen runs, and one crash never takes down the feed.
import {
  Component,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefAttributes,
} from 'react'
import { Button } from '../../../design/ui'
import type { GameDefinition, GameHandle, GameProps, GameResult } from '../games/types'

type LoadedGame = ComponentType<GameProps & RefAttributes<GameHandle>>

class GameErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(error: Error) {
    console.error('Game crashed', error)
  }
  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="grid aspect-square w-full place-content-center gap-4 text-center text-white">
        <p className="font-semibold">This game crashed.</p>
        <Button onClick={() => this.setState({ hasError: false })}>Start over</Button>
      </div>
    )
  }
}

export function GameFrame({
  definition,
  runKey,
  isVisible,
  isPaused,
  onGameOver,
}: {
  definition: GameDefinition
  /** Changing this starts a fresh run */
  runKey: number
  isVisible: boolean
  isPaused: boolean
  onGameOver: (result: GameResult) => void
}) {
  const [Game, setGame] = useState<LoadedGame | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  const hasStarted = useRef(false)

  useEffect(() => {
    if (!isVisible || hasStarted.current) return
    hasStarted.current = true
    definition.load().then(
      (module) => setGame(() => module.default),
      (error: unknown) => {
        console.error(`Could not load ${definition.id}`, error)
        setHasFailed(true)
      },
    )
  }, [definition, isVisible])

  if (!Game) {
    return (
      <div className="grid aspect-square w-full place-content-center text-lg font-bold text-white/70">
        {hasFailed ? 'This game did not load. Check your connection.' : definition.title}
      </div>
    )
  }
  return (
    <GameErrorBoundary key={runKey}>
      <Game onGameOver={onGameOver} paused={isPaused} />
    </GameErrorBoundary>
  )
}
