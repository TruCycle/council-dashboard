import { describe, expect, it } from 'vitest'
import {
  boundaryPath,
  cellFromCount,
  isFormulaCell,
  snapshotId,
  snapshotIndexPath,
  snapshotPath,
  sumRuleHolds,
  UPLOAD_DATASETS,
  UPLOAD_TEMPLATES,
} from './index'

describe('cellFromCount', () => {
  it('gives a real zero for 0', () => {
    expect(cellFromCount(0)).toEqual({ state: 'zero' })
  })
  it('suppresses 1 to k - 1', () => {
    for (const n of [1, 2, 3, 4]) expect(cellFromCount(n)).toEqual({ state: 'suppressed' })
  })
  it('publishes k and more', () => {
    expect(cellFromCount(5)).toEqual({ state: 'value', value: 5 })
    expect(cellFromCount(412)).toEqual({ state: 'value', value: 412 })
  })
  it('uses the k that it is given', () => {
    expect(cellFromCount(9, 10)).toEqual({ state: 'suppressed' })
  })
  it('refuses a count that is not a whole number of 0 or more', () => {
    expect(() => cellFromCount(-1)).toThrow(RangeError)
    expect(() => cellFromCount(1.5)).toThrow(RangeError)
    expect(() => cellFromCount(Number.NaN)).toThrow(RangeError)
  })
})

describe('sumRuleHolds', () => {
  it('is true when the outcomes add up to Listed', () => {
    expect(sumRuleHolds({ C1: 412, C3: 187, C4: 23, C5: 64, C6: 97, C8: 41 })).toBe(true)
  })
  it('is false when one item has no outcome', () => {
    expect(sumRuleHolds({ C1: 412, C3: 187, C4: 23, C5: 64, C6: 96, C8: 41 })).toBe(false)
  })
})

describe('paths', () => {
  it('builds the path of a snapshot file', () => {
    expect(snapshotPath('council-a', '2026-12-07-r1', 'overview.json')).toBe(
      'snapshots/council-a/2026-12-07-r1/overview.json',
    )
    expect(snapshotIndexPath('council-a')).toBe('snapshots/council-a/index.json')
    expect(boundaryPath('council-a', 'v1')).toBe('boundaries/council-a/v1.geojson')
  })
  it('refuses an id that could leave the council folder', () => {
    for (const bad of ['../council-b', 'council-a/..', 'a/b', '', 'A', '.', 'a b', 'a%2fb']) {
      expect(() => snapshotPath(bad, '2026-12-07-r1', 'overview.json')).toThrow(RangeError)
      expect(() => snapshotPath('council-a', bad, 'overview.json')).toThrow(RangeError)
      expect(() => snapshotIndexPath(bad)).toThrow(RangeError)
      expect(() => boundaryPath(bad, 'v1')).toThrow(RangeError)
    }
  })
  it('refuses a file that is not in the contract', () => {
    // @ts-expect-error a file outside the list
    expect(() => snapshotPath('council-a', '2026-12-07-r1', '../index.json')).toThrow(RangeError)
  })
  it('builds a snapshot id', () => {
    expect(snapshotId('2026-12-07', 1)).toBe('2026-12-07-r1')
    expect(() => snapshotId('07/12/2026', 1)).toThrow(RangeError)
    expect(() => snapshotId('2026-12-07', 0)).toThrow(RangeError)
  })
})

describe('uploads', () => {
  it('finds a formula cell', () => {
    for (const text of ['=SUM(A1)', '+1', '-1', '@cmd', '  =1']) expect(isFormulaCell(text)).toBe(true)
    for (const text of ['12', 'E05000001', '', 'a=b']) expect(isFormulaCell(text)).toBe(false)
  })
  it('has one template for each dataset', () => {
    for (const dataset of UPLOAD_DATASETS) {
      expect(UPLOAD_TEMPLATES[dataset].slice(0, 2)).toEqual(['period_start', 'period_end'])
    }
  })
})
