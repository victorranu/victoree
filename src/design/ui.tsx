import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

/** The few shared parts every app is made of. */

type ButtonKind = 'primary' | 'quiet' | 'plain'

const BUTTON_STYLES: Record<ButtonKind, string> = {
  primary: 'bg-accent text-on-accent hover:opacity-90',
  quiet: 'bg-soft text-ink hover:bg-line',
  plain: 'text-accent hover:bg-soft',
}

export function Button({
  kind = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40 ${BUTTON_STYLES[kind]} ${className}`}
      {...props}
    />
  )
}

/** A row of choices where exactly one is on. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-soft p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-9 flex-1 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition ${
            option.value === value ? 'bg-chosen text-ink shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  hint,
  isOn,
  onChange,
}: {
  label: string
  hint?: string
  isOn: boolean
  onChange: (isOn: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      onClick={() => onChange(!isOn)}
      className="flex min-h-11 w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${isOn ? 'border-accent bg-accent' : 'border-muted bg-soft'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-5.5 rounded-full transition-transform ${isOn ? 'translate-x-5 bg-on-accent' : 'bg-muted'}`}
        />
      </span>
    </button>
  )
}

/** Slides up on phones, sits in the middle on larger screens. Escape and a tap outside close it. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // The title, not the Close button, so opening a sheet does not draw a ring around the X.
    const first = dialog?.querySelector<HTMLElement>('[data-focus-first]') ?? titleRef.current
    first?.focus()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-full animate-rise overflow-y-auto overscroll-contain rounded-t-3xl bg-raised text-ink shadow-float backdrop:bg-black/45 sm:my-auto sm:max-w-md sm:rounded-3xl"
    >
      <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2
            ref={titleRef}
            id={titleId}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight focus:outline-none"
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-soft"
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-4 pt-6 pb-5 sm:pt-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {children}
    </header>
  )
}

export function Notice({
  children,
  tone = 'plain',
}: {
  children: ReactNode
  tone?: 'plain' | 'warn' | 'bad'
}) {
  const styles = {
    plain: 'bg-soft text-ink',
    warn: 'bg-warn-soft text-warn',
    bad: 'bg-soft text-bad',
  }[tone]
  return (
    <div
      role={tone === 'plain' ? undefined : 'alert'}
      className={`rounded-2xl px-4 py-3 text-[15px] ${styles}`}
    >
      {children}
    </div>
  )
}

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  arcade:
    'M7 8h10a4 4 0 014 4v2a4 4 0 01-7 2.6h-4A4 4 0 013 14v-2a4 4 0 014-4zM8 11v4M6 13h4M16 12h.01M18 14h.01',
  golf: 'M7 21V4l10 4-10 4M4 21h14',
  poker: 'M12 3c4 4 7 6 7 9.5a3.5 3.5 0 01-6 2.5l1 5h-4l1-5a3.5 3.5 0 01-6-2.5C5 9 8 7 12 3z',
  focus: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z',
  odds: 'M6 18L18 6M8 9a2 2 0 100-4 2 2 0 000 4zM16 19a2 2 0 100-4 2 2 0 000 4z',
  about: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c1-4 4-5 7-5s6 1 7 5',
  close: 'M6 6l12 12M18 6L6 18',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  chevron: 'M9 5l7 7-7 7',
  settings:
    'M4 7h10M18 7h2M16 9a2 2 0 100-4 2 2 0 000 4zM4 17h2M10 17h10M8 19a2 2 0 100-4 2 2 0 000 4z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  heart:
    'M12 20s-7.5-4.6-9-9.2C2 7.500 4.200 4.800 7.200 4.800c2 0 3.700 1.100 4.800 2.900 1.100-1.800 2.800-2.900 4.800-2.900 3 0 5.200 2.700 4.200 6-1.500 4.600-9 9.200-9 9.200z',
  comment: 'M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z',
  sparkle: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

export function IconButton({
  icon,
  label,
  className = '',
  ...props
}: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink disabled:opacity-30 ${className}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  )
}

export const FIELD =
  'min-h-11 w-full rounded-xl border border-transparent bg-soft px-3 text-ink placeholder:text-muted focus:border-accent focus:outline-none'
