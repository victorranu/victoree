import { useState } from 'react'
import { ApiError } from '../../../api/client'
import { editGame } from '../../../api/forge'
import { advanceProgress, startProgress, type Progress } from './progress'

/** One AI change to a game. It lives on the page, so closing the sheet does not lose it. */
export function useEdit(publicId: string, onSettled: (isDone: boolean) => void) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const edit = async (change: string) => {
    setProblem(null)
    setProgress(startProgress())
    let isDone = false
    try {
      await editGame(publicId, change, (update) =>
        setProgress((previous) => previous && advanceProgress(previous, update)),
      )
      isDone = true
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
    } finally {
      setProgress(null)
    }
    onSettled(isDone)
  }
  return { progress, problem, edit }
}
