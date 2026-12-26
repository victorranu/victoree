export const BOX =
  'flex items-baseline rounded-2xl border-2 border-transparent bg-soft px-3 py-3 focus-within:border-accent sm:px-4'
export const INPUT = 'w-full min-w-0 bg-transparent font-bold tracking-tight focus:outline-none'

/** A dollar amount that can be typed over. */
export function MoneyField({
  label,
  value,
  onType,
  className = '',
}: {
  label: string
  value: string
  onType: (text: string) => void
  className?: string
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[15px] font-semibold">{label}</span>
      <span className={BOX}>
        <span className="text-2xl font-bold text-muted sm:text-4xl">$</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onType(event.target.value)}
          className={`${INPUT} text-2xl sm:text-4xl ${className}`}
        />
      </span>
    </label>
  )
}
