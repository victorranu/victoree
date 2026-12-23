import { useCallback, useEffect, useState, type ReactNode } from 'react'

const SHOWN_MS = 7000

/** Lets big changes happen in one tap, with a way back instead of an "are you sure?". */
export function useUndo<T>(restore: (previous: T) => void): {
  offerUndo: (message: string, previous: T) => void
  toast: ReactNode
} {
  const [offer, setOffer] = useState<{ message: string; previous: T } | null>(null)
  useEffect(() => {
    if (!offer) return
    const timer = setTimeout(() => setOffer(null), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [offer])
  const offerUndo = useCallback(
    (message: string, previous: T) => setOffer({ message, previous }),
    [],
  )
  const toast = offer && (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(var(--tabs)+1rem)] z-40 mx-auto flex max-w-sm animate-rise items-center justify-between gap-4 rounded-full bg-ink py-1.5 pr-1.5 pl-5 text-page shadow-float"
    >
      <span className="truncate">{offer.message}</span>
      <button
        type="button"
        onClick={() => {
          restore(offer.previous)
          setOffer(null)
        }}
        className="min-h-10 rounded-full bg-page px-4 font-semibold text-ink"
      >
        Undo
      </button>
    </div>
  )
  return { offerUndo, toast }
}
