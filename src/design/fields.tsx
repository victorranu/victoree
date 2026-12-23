import { useState } from 'react'
import { parseDollars } from '../../shared/money'
import { FIELD, IconButton } from './ui'

const asDollars = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)

/** A dollar amount. Only complete amounts are passed on, and leaving the field tidies it. */
export function MoneyField({
  label,
  cents,
  onChange,
  isLabelHidden = false,
}: {
  label: string
  cents: number
  onChange: (cents: number) => void
  isLabelHidden?: boolean
}) {
  const [text, setText] = useState<string | null>(null)
  return (
    <label className="block">
      <span className={isLabelHidden ? 'sr-only' : 'mb-1 block text-sm font-semibold'}>
        {label}
      </span>
      <span className="relative block">
        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-muted">$</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          value={text ?? asDollars(cents)}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setText(event.target.value)
            const next = parseDollars(event.target.value)
            if (next !== null) onChange(next)
          }}
          onBlur={() => setText(null)}
          className={`${FIELD} pl-7 font-semibold`}
        />
      </span>
    </label>
  )
}

/** A whole number that may be blank. */
export function CountField({
  label,
  value,
  onChange,
  max = 1_000_000,
  className = FIELD,
  placeholder,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  max?: number
  className?: string
  placeholder?: string
}) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      autoComplete="off"
      value={value ?? ''}
      placeholder={placeholder}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '')
        onChange(digits === '' ? null : Math.min(max, Number(digits)))
      }}
      className={className}
    />
  )
}

/** Minus, number, plus. The first tap on a blank value lands on `start`, usually par. */
export function Stepper({
  label,
  value,
  start,
  min = 0,
  max,
  onChange,
}: {
  label: string
  value: number | null
  start: number
  min?: number
  max: number
  onChange: (value: number | null) => void
}) {
  const step = (by: number) =>
    onChange(value === null ? start : Math.min(max, Math.max(min, value + by)))
  return (
    <div role="group" aria-label={label} className="flex items-center rounded-full bg-soft">
      <IconButton
        icon="minus"
        label={`${label}, one less`}
        disabled={value !== null && value <= min}
        onClick={() => step(-1)}
      />
      <CountField
        label={label}
        value={value}
        max={max}
        placeholder="–"
        onChange={(next) => onChange(next !== null && next < min ? null : next)}
        className="h-11 w-9 rounded-lg bg-transparent text-center text-xl font-bold placeholder:text-muted focus:outline-2 focus:outline-accent"
      />
      <IconButton
        icon="plus"
        label={`${label}, one more`}
        disabled={value === max}
        onClick={() => step(1)}
      />
    </div>
  )
}

/** A name or option that is either on or off. */
export function Chip({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 text-[15px] font-semibold transition active:scale-[0.97] ${isOn ? 'border-accent bg-accent text-on-accent' : 'border-line text-ink hover:border-accent'}`}
    >
      {children}
    </button>
  )
}
