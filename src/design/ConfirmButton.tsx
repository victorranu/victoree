import { useEffect, useState } from 'react'
import { Button } from './ui'

const FORGET_MS = 4000

/** For things that cannot be undone: the first tap asks, the second one does it. */
export function ConfirmButton({
  label,
  question = 'Sure?',
  onConfirm,
}: {
  label: string
  question?: string
  onConfirm: () => void
}) {
  const [isAsking, setIsAsking] = useState(false)
  useEffect(() => {
    if (!isAsking) return
    const timer = setTimeout(() => setIsAsking(false), FORGET_MS)
    return () => clearTimeout(timer)
  }, [isAsking])
  return (
    <Button
      kind="quiet"
      className={`px-4 ${isAsking ? 'text-bad' : ''}`}
      onClick={() => {
        setIsAsking(!isAsking)
        if (isAsking) onConfirm()
      }}
    >
      {isAsking ? question : label}
    </Button>
  )
}
