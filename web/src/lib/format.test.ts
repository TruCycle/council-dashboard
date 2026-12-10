import { describe, expect, it } from 'vitest'
import { formatCount, formatDateTime, formatDayMonth, formatWeek } from './format'

describe('format', () => {
  it('adds a thousands separator', () => {
    expect(formatCount(1574)).toBe('1,574')
    expect(formatCount(97)).toBe('97')
  })
  it('names a listing week', () => {
    expect(formatWeek('2026-11-30')).toBe('30 Nov to 6 Dec 2026')
    expect(formatWeek('2026-11-23')).toBe('23 to 29 Nov 2026')
    expect(formatWeek('2026-12-28')).toBe('28 Dec 2026 to 3 Jan 2027')
    expect(formatWeek('2026-11-23', false)).toBe('23 to 29 Nov')
  })
  it('shows a time in UK time', () => {
    expect(formatDateTime('2026-12-07T06:00:00Z')).toBe('7 Dec 2026, 06:00')
    expect(formatDateTime('2026-07-06T05:00:00Z')).toBe('6 Jul 2026, 06:00')
    expect(formatDayMonth('2026-12-14T06:00:00Z')).toBe('14 Dec')
  })
})
