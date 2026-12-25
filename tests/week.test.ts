import { describe, expect, it } from 'vitest'
import { formatWeekDates, formatWeekKey, previousWeekKey, weekAt } from '../shared/week.js'

/** Noon UTC is the same calendar day in Pacific time. */
const noon = (date: string) => Date.parse(`${date}T20:00:00Z`)

describe('week numbers (DEC-004)', () => {
  it.each([
    ['2026-12-22', 202652],
    ['2026-12-26', 202652],
    ['2026-12-27', 202701],
    ['2027-01-01', 202701],
    ['2027-01-03', 202702],
    ['2027-03-14', 202712],
    ['2027-12-25', 202752],
    ['2027-12-26', 202801],
  ])('%s is %i', (date, weekKey) => {
    expect(weekAt(noon(date)).weekKey).toBe(weekKey)
  })

  it.each([
    ['winter', '2026-12-27T07:59:59Z', '2026-12-27T08:00:00Z', 202652, 202701],
    ['clocks go forward', '2027-03-14T07:59:59Z', '2027-03-14T08:00:00Z', 202711, 202712],
    ['summer', '2027-07-04T06:59:59Z', '2027-07-04T07:00:00Z', 202727, 202728],
    ['clocks go back', '2027-11-07T06:59:59Z', '2027-11-07T07:00:00Z', 202745, 202746],
  ])('flips exactly at Sunday midnight Pacific: %s', (_name, before, after, first, second) => {
    expect(weekAt(Date.parse(before)).weekKey).toBe(first)
    expect(weekAt(Date.parse(after)).weekKey).toBe(second)
    expect(weekAt(Date.parse(before)).endsAtMs).toBe(Date.parse(after))
  })

  it('never skips or repeats a week over ten years', () => {
    let previous = weekAt(noon('2026-01-04'))
    for (let week = 1; week < 520; week += 1) {
      const current = weekAt(previous.endsAtMs)
      const isNext =
        current.weekNo === previous.weekNo + 1 && current.weekYear === previous.weekYear
      const isNewYear = current.weekNo === 1 && current.weekYear === previous.weekYear + 1
      expect(isNext || isNewYear).toBe(true)
      expect(previousWeekKey(previous.endsAtMs)).toBe(previous.weekKey)
      previous = current
    }
  })

  it.each([
    ['2026-12-20', 'Dec 20 to Dec 26'],
    ['2026-12-26', 'Dec 20 to Dec 26'],
    ['2026-12-27', 'Dec 27 to Jan 2'],
    ['2027-03-14', 'Mar 14 to Mar 20'],
    ['2027-11-07', 'Nov 7 to Nov 13'],
  ])('the week with %s runs %s', (date, dates) => {
    expect(formatWeekDates(weekAt(noon(date)))).toBe(dates)
  })

  it('formats with and without the year', () => {
    expect(formatWeekKey(202652)).toBe('Week 52')
    expect(formatWeekKey(202701, true)).toBe('Week 1 · 2027')
  })
})
