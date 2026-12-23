import { describe, expect, it } from 'vitest'
import { formatOdds, parseOdds, payout, type OddsField } from '../shared/odds.js'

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
})
