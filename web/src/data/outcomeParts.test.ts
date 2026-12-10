import { cell, type CountId, type Cell } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { outcomeParts, sharePercent } from './outcomeParts'

function counts(over: Partial<Record<CountId, Cell>>): Record<CountId, Cell> {
  return {
    C1: cell.value(412), C2: cell.notCaptured(), C3: cell.value(97), C4: cell.notCaptured(),
    C5: cell.notCaptured(), C6: cell.value(188), C7: cell.value(203), C8: cell.value(46), ...over,
  }
}

describe('outcomeParts', () => {
  it('has one part for each outcome count of the contract', () => {
    const parts = outcomeParts(counts({}))
    expect(parts.filter((p) => p.id !== 'rest').map((p) => p.id)).toEqual(['C3', 'C8', 'C4', 'C5', 'C6'])
  })

  it('adds the rest as "Outcome not captured" when an outcome is not captured', () => {
    const rest = outcomeParts(counts({})).find((p) => p.id === 'rest')
    expect(rest?.label).toBe('Outcome not captured')
    expect(rest?.cell).toEqual(cell.value(81))
  })

  it('never works out the rest when a cell is suppressed (no subtraction)', () => {
    expect(outcomeParts(counts({ C8: cell.suppressed() })).some((p) => p.id === 'rest')).toBe(false)
    expect(outcomeParts(counts({ C1: cell.partialTotal(400) })).some((p) => p.id === 'rest')).toBe(false)
  })

  it('has no rest when every outcome is captured', () => {
    const all = counts({ C4: cell.value(40), C5: cell.value(41) })
    expect(outcomeParts(all).some((p) => p.id === 'rest')).toBe(false)
  })

  it('works out a share only from two published figures', () => {
    expect(sharePercent(cell.value(97), cell.value(412))).toBe(24)
    expect(sharePercent(cell.zero(), cell.value(412))).toBe(0)
    expect(sharePercent(cell.suppressed(), cell.value(412))).toBeNull()
    expect(sharePercent(cell.value(97), cell.zero())).toBeNull()
  })
})
