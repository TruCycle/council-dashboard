import { describe, expect, it } from 'vitest'
import {
  boundaryPath,
  cell,
  cellFromCount,
  findRecoverableCells,
  isMonday,
  protectTable,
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
  it('refuses a threshold below the contract threshold', () => {
    for (const k of [0, 1, 4, -1, 5.5, Number.NaN]) {
      expect(() => cellFromCount(1, k)).toThrow(RangeError)
    }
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
  it('is false for a negative or part count', () => {
    expect(sumRuleHolds({ C1: 0, C3: 1, C4: -1, C5: 0, C6: 0, C8: 0 })).toBe(false)
    expect(sumRuleHolds({ C1: 1, C3: 0.5, C4: 0.5, C5: 0, C6: 0, C8: 0 })).toBe(false)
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
    expect(() => snapshotId('2026-13-45', 1)).toThrow(RangeError)
    expect(() => snapshotId('2026-02-30', 1)).toThrow(RangeError)
    expect(() => snapshotId('2026-12-08', 1)).toThrow(RangeError) // a Tuesday
    expect(isMonday('2026-11-30')).toBe(true)
    expect(() => snapshotId('2026-12-07', 0)).toThrow(RangeError)
  })
})

describe('uploads', () => {
  it('finds a formula cell', () => {
    for (const text of ['=SUM(A1)', '+1', '-1', '@cmd', '  =1', '\t1', '\r=1']) expect(isFormulaCell(text)).toBe(true)
    for (const text of ['12', 'a-w01', '', 'a=b']) expect(isFormulaCell(text)).toBe(false)
  })
  it('has one template for each dataset', () => {
    for (const dataset of UPLOAD_DATASETS) {
      expect(UPLOAD_TEMPLATES[dataset].slice(0, 2)).toEqual(['period_start', 'period_end'])
    }
  })
})

describe('complementary suppression', () => {
  const v = cell.value
  const hidden = cell.suppressed()

  it('finds a line with one suppressed part and an exact total', () => {
    expect(
      findRecoverableCells([
        { name: 'unsafe', parts: [v(10), hidden, v(7)], total: v(20) },
        { name: 'two hidden', parts: [v(10), hidden, hidden], total: v(16) },
        { name: 'partial total', parts: [v(10), hidden], total: cell.partialTotal(10) },
        { name: 'open part', parts: [v(10), hidden, cell.notCaptured()], total: v(20) },
        { name: 'none hidden', parts: [v(10), cell.zero()], total: v(10) },
        { name: 'zero total', parts: [hidden, cell.zero()], total: cell.zero() },
      ]),
    ).toEqual(['unsafe', 'zero total'])
  })

  it('protects rows and columns of a table', () => {
    const raw = [
      [40, 30, 20],
      [12, 3, 9],
      [8, 16, 6],
    ]
    const t = protectTable(raw)
    const lines = [
      ...t.cells.map((parts, r) => ({ name: `row ${r}`, parts, total: t.rowTotals[r]! })),
      ...raw[0]!.map((_, c) => ({
        name: `column ${c}`,
        parts: t.cells.map((row) => row[c]!),
        total: t.columnTotals[c]!,
      })),
    ]
    expect(findRecoverableCells(lines)).toEqual([])
    expect(t.cells[1]![1]).toEqual(hidden)
    expect(t.grandTotal).toEqual(v(144))
    for (const row of t.cells) {
      for (const c of row) if (c.state === 'value') expect(c.value).toBeGreaterThanOrEqual(5)
    }
  })

  it('never leaves one suppressed cell in a line, for many tables', () => {
    let seed = 7
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    for (let n = 0; n < 300; n++) {
      const rows = 2 + Math.floor(next() * 4)
      const cols = 2 + Math.floor(next() * 4)
      const raw = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => Math.floor(next() * 14)),
      )
      const t = protectTable(raw)
      const lines = [
        ...t.cells.map((parts, r) => ({ name: `t${n} row ${r}`, parts, total: t.rowTotals[r]! })),
        ...Array.from({ length: cols }, (_, c) => ({
          name: `t${n} column ${c}`,
          parts: t.cells.map((row) => row[c]!),
          total: t.columnTotals[c]!,
        })),
      ]
      expect(findRecoverableCells(lines)).toEqual([])
      t.cells.forEach((row, r) =>
        row.forEach((c, i) => {
          if (c.state === 'value') expect(c.value).toBe(raw[r]![i])
          if (raw[r]![i]! > 0 && raw[r]![i]! < 5) expect(c.state).toBe('suppressed')
        }),
      )
    }
  })

  it('refuses rows of different lengths', () => {
    expect(() => protectTable([[1, 2], [3]])).toThrow(RangeError)
  })
})
