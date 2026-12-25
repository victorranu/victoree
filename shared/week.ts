/**
 * Week math for the whole site (DEC-004). Weeks run Sunday to Saturday in Pacific time, and week 1
 * is the week that contains January 1. All math is on calendar dates, so clock changes cannot move
 * a row into the wrong week.
 */

export const SITE_TIME_ZONE = 'America/Los_Angeles'
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const PACIFIC_UTC_OFFSETS_H = [7, 8]

export interface WeekInfo {
  /** weekYear * 100 + weekNo, for example 202652 */
  weekKey: number
  weekYear: number
  weekNo: number
  /** Next Sunday at midnight Pacific, in epoch milliseconds */
  endsAtMs: number
}

const pacificFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
})

/** Day indexes are already Pacific calendar dates, so they are read back in UTC. */
const dayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
})

function pacificParts(ms: number): { dayIndex: number; hour: number } {
  const parts = Object.fromEntries(
    pacificFormat.formatToParts(ms).map((part) => [part.type, Number(part.value)]),
  )
  return {
    dayIndex: Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS,
    hour: parts.hour,
  }
}

/** Days since 1970-01-01 of the Pacific calendar date at this instant. */
export function pacificDayIndex(ms: number): number {
  return pacificParts(ms).dayIndex
}

/** Day index of the Sunday on or before the given day. 1970-01-01 was a Thursday. */
function sundayOnOrBefore(dayIndex: number): number {
  return dayIndex - ((dayIndex + 4) % 7)
}

/** The instant a Pacific calendar day begins. Midnight always exists: clocks change at 2 am. */
function pacificMidnightMs(dayIndex: number): number {
  for (const offsetH of PACIFIC_UTC_OFFSETS_H) {
    const candidate = dayIndex * DAY_MS + offsetH * HOUR_MS
    const parts = pacificParts(candidate)
    if (parts.dayIndex === dayIndex && parts.hour === 0) return candidate
  }
  throw new Error(`No Pacific midnight found for day index ${dayIndex}`)
}

/** The week that contains this instant. */
export function weekAt(ms: number): WeekInfo {
  const sunday = sundayOnOrBefore(pacificDayIndex(ms))
  // A week that crosses New Year belongs to the new year, which is the year of its Saturday.
  const weekYear = new Date((sunday + 6) * DAY_MS).getUTCFullYear()
  const firstSunday = sundayOnOrBefore(Date.UTC(weekYear, 0, 1) / DAY_MS)
  const weekNo = (sunday - firstSunday) / 7 + 1
  return {
    weekKey: weekYear * 100 + weekNo,
    weekYear,
    weekNo,
    endsAtMs: pacificMidnightMs(sunday + 7),
  }
}

/** The week before the one that contains this instant. */
export function previousWeekKey(ms: number): number {
  const lastSaturday = sundayOnOrBefore(pacificDayIndex(ms)) - 1
  return weekAt(pacificMidnightMs(lastSaturday)).weekKey
}

/** The first and last day of the week: "Dec 20 to Dec 26". */
export function formatWeekDates({ endsAtMs }: Pick<WeekInfo, 'endsAtMs'>): string {
  const nextSunday = pacificDayIndex(endsAtMs)
  const format = (dayIndex: number) => dayFormat.format(dayIndex * DAY_MS)
  return `${format(nextSunday - 7)} to ${format(nextSunday - 1)}`
}

/** "Week 52", or "Week 52 · 2026" when the year matters. */
export function formatWeekKey(weekKey: number, withYear = false): string {
  const weekNo = weekKey % 100
  return withYear ? `Week ${weekNo} · ${Math.floor(weekKey / 100)}` : `Week ${weekNo}`
}
