import { describe, expect, it } from 'vitest'
import {
  betPath,
  formatOdds,
  parseBetLink,
  parseOdds,
  payout,
  stakeToWin,
  toBet,
  type OddsField,
} from '../shared/odds.js'

describe('odds (DEC-007)', () => {
  it('20¢ per contract is +400, 5.00 and 4:1, and $10 wins $40 for a $50 payout', () => {
    const p = parseOdds('price', '20')!
    expect(formatOdds(p)).toEqual({
      price: '20',
      percent: '20',
      american: '+400',
      decimal: '5.00',
      fractional: '4:1',
    })
    expect(payout(p, 1000)).toEqual({ profitCents: 4000, totalCents: 5000 })
  })

  it.each([
    ['50', '−100', '2.00', '1:1'],
    ['25', '+300', '4.00', '3:1'],
    ['60', '−150', '1.67', '2:3'],
    ['75', '−300', '1.33', '1:3'],
    ['33.3', '+200', '3.00', '≈2:1'],
    ['99', '−9900', '1.01', '1:99'],
    ['99.9', '−99900', '1.00', '1:999'],
    ['0.5', '+19900', '200.00', '199:1'],
  ])('%s%% is %s, %s, %s', (percent, american, decimal, fractional) => {
    expect(formatOdds(parseOdds('percent', percent)!)).toMatchObject({
      american,
      decimal,
      fractional,
    })
  })

  it.each<[OddsField, string]>([
    ['american', '+400'],
    ['american', '400'],
    ['decimal', '5'],
    ['decimal', '5.00'],
    ['fractional', '4:1'],
    ['fractional', '4/1'],
    ['fractional', '4'],
    ['price', '20¢'],
    ['percent', '20%'],
  ])('typing %s %s also means 20%%', (field, text) => {
    expect(parseOdds(field, text)).toEqual({ num: 1, den: 5 })
  })

  it('reads favorites with either minus sign', () => {
    expect(parseOdds('american', '-150')).toEqual({ num: 3, den: 5 })
    expect(parseOdds('american', '−150')).toEqual({ num: 3, den: 5 })
  })

  it.each<[OddsField, string]>([
    ['price', ''],
    ['price', '0'],
    ['price', '100'],
    ['price', '120'],
    ['price', 'abc'],
    ['american', '50'],
    ['american', '-'],
    ['decimal', '1'],
    ['decimal', '0.5'],
    ['decimal', '0'],
    ['fractional', '0:1'],
    ['fractional', '1:0'],
    ['fractional', '1:2:3'],
  ])('%s %j is not usable yet', (field, text) => expect(parseOdds(field, text)).toBeNull())

  it('converts US odds and percent both ways', () => {
    const fromUs = parseOdds('american', '+270')!
    expect(formatOdds(fromUs)).toMatchObject({ percent: '27.03', american: '+270' })
    expect(formatOdds(parseOdds('percent', '27')!)).toMatchObject({ american: '+270' })
    expect(payout(fromUs, 1000)).toEqual({ profitCents: 2700, totalCents: 3700 })
  })
})

describe('the stake that wins an amount', () => {
  it.each<[string, number, number, number]>([
    ['+400', 5000, 1250, 5000],
    ['-150', 10000, 15000, 10000],
    ['+270', 5000, 1852, 5000],
    ['+19900', 5000, 25, 4975], // a cent of stake wins $1.99, so this is as close as it gets
    ['+19900', 1, 1, 199], // never a stake of nothing
  ])('%s to win %i cents risks %i', (odds, winCents, stakeCents, profitCents) => {
    const p = parseOdds('american', odds)!
    expect(stakeToWin(p, winCents)).toBe(stakeCents)
    expect(payout(p, stakeCents).profitCents).toBe(profitCents)
  })

  it('has no answer for a win of nothing, or one too big to work out', () => {
    expect(stakeToWin({ num: 1, den: 5 }, 0)).toBeNull()
    expect(stakeToWin({ num: 999_999, den: 1_000_000 }, 1e12)).toBeNull()
  })
})

describe('bet links', () => {
  it.each<[OddsField, string]>([
    ['american', '+270'],
    ['american', '-150'],
    ['percent', '33.3'],
    ['fractional', '7:2'],
    ['decimal', '3.75'],
  ])('%s %s survives the trip through a link exactly', (field, text) => {
    const odds = parseOdds(field, text)!
    const [, , , oddsPart, stakePart] = betPath({ odds, stakeCents: 1050 }).split('/')
    expect(parseBetLink(oddsPart, stakePart)).toEqual({ odds, stakeCents: 1050 })
  })

  it.each([
    ['10-37', '0'],
    ['10-37', '-5'],
    ['10-37', '9999999999'],
    ['37-10', '1000'],
    ['0-5', '1000'],
    ['1-999999999999999', '999999999'],
    ['+270', '1000'],
    ['<b>', '1000'],
    ['10-37', '10.5'],
  ])('refuses %s with stake %s', (odds, stake) => expect(parseBetLink(odds, stake)).toBeNull())

  it('refuses a stake that is not whole cents', () => expect(toBet(1, 5, 10.5)).toBeNull())
})
