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
  it('has exactly one part for each outcome count of the contract, and no other part', () => {
    expect(outcomeParts(counts({})).map((p) => p.id)).toEqual(['C3', 'C8', 'C4', 'C5', 'C6'])
  })

  it('passes each cell on as it is: no figure is worked out', () => {
    const input = counts({})
    for (const part of outcomeParts(input)) expect(part.cell).toBe(input[part.id])
    // 412 - 97 - 46 - 188 = 81. That figure is not published, so it is not shown.
    expect(JSON.stringify(outcomeParts(input))).not.toContain('81')
  })

  it('works out a share only from two published figures', () => {
    expect(sharePercent(cell.value(97), cell.value(412))).toBe(24)
    expect(sharePercent(cell.zero(), cell.value(412))).toBe(0)
    expect(sharePercent(cell.suppressed(), cell.value(412))).toBeNull()
    expect(sharePercent(cell.partialTotal(90), cell.value(412))).toBeNull()
    expect(sharePercent(cell.value(97), cell.zero())).toBeNull()
    expect(sharePercent(cell.value(97), cell.partialTotal(400))).toBeNull()
  })

  it('rounds an exact half up, with the ratePercent rule of the contract (BLK-1)', () => {
    expect(sharePercent(cell.value(23), cell.value(40))).toBe(58)
    expect(sharePercent(cell.value(29), cell.value(200))).toBe(15)
    expect(sharePercent(cell.value(57), cell.value(200))).toBe(29)
  })
})
