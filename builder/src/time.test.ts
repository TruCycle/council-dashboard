import { describe, expect, it } from 'vitest'
import { listingWeekStart } from '@council/fixtures/expected-totals'
import { addDays, isIsoUtc, ukMidnightUtc, ukWeekStart } from './time'

describe('ukWeekStart', () => {
  it('gives Monday 00:00 Europe/London in winter time (UTC)', () => {
    expect(ukWeekStart('2026-11-30T00:00:00Z')).toBe('2026-11-30')
    expect(ukWeekStart('2026-11-29T23:59:59Z')).toBe('2026-11-23')
    expect(ukWeekStart('2026-12-06T23:59:59Z')).toBe('2026-11-30')
  })

  it('gives Monday 00:00 Europe/London in summer time (UTC + 1)', () => {
    // Sunday 5 July 2026 23:30 UTC is Monday 6 July 00:30 in London.
    expect(ukWeekStart('2026-07-05T23:30:00Z')).toBe('2026-07-06')
    expect(ukWeekStart('2026-07-05T22:59:59Z')).toBe('2026-06-29')
    expect(ukWeekStart('2026-07-05T23:00:00Z')).toBe('2026-07-06')
  })

  it('changes at 01:00 UTC on the last Sundays of March and October', () => {
    // 2026-03-29 and 2026-10-25 are the change days.
    expect(ukWeekStart('2026-03-29T00:59:59Z')).toBe('2026-03-23')
    expect(ukWeekStart('2026-03-29T23:00:00Z')).toBe('2026-03-30')
    expect(ukWeekStart('2026-10-25T23:00:00Z')).toBe('2026-10-19')
    expect(ukWeekStart('2026-10-26T00:00:00Z')).toBe('2026-10-26')
  })

  it('agrees with the independent pass of the fixtures on every hour of two years', () => {
    const start = Date.parse('2025-01-01T00:00:00Z')
    for (let h = 0; h < 2 * 366 * 24; h += 1) {
      const t = new Date(start + h * 3_600_000 + 1_800_000).toISOString()
      expect(ukWeekStart(t)).toBe(listingWeekStart(t))
    }
  })

  it('refuses a bad time', () => {
    expect(() => ukWeekStart('not a time')).toThrow(RangeError)
  })
})

describe('time helpers', () => {
  it('gives 00:00 in London as a UTC time', () => {
    expect(ukMidnightUtc('2026-12-07')).toBe('2026-12-07T00:00:00Z')
    expect(ukMidnightUtc('2026-07-20')).toBe('2026-07-19T23:00:00Z')
    expect(ukMidnightUtc('2026-03-30')).toBe('2026-03-29T23:00:00Z')
    expect(ukMidnightUtc('2026-10-26')).toBe('2026-10-26T00:00:00Z')
  })

  it('adds days to a date', () => {
    expect(addDays('2026-11-30', -7)).toBe('2026-11-23')
    expect(addDays('2026-03-23', 7)).toBe('2026-03-30')
  })

  it('accepts only ISO 8601 UTC times', () => {
    expect(isIsoUtc('2026-11-30T10:00:00Z')).toBe(true)
    expect(isIsoUtc('2026-11-30T10:00:00.123Z')).toBe(true)
    expect(isIsoUtc('2026-11-30T10:00:00+01:00')).toBe(false)
    expect(isIsoUtc('2026-11-30 10:00:00Z')).toBe(false)
    expect(isIsoUtc('2026-02-30T10:00:00Z')).toBe(false)
    expect(isIsoUtc('2026-11-30T24:00:00Z')).toBe(false)
  })
})
