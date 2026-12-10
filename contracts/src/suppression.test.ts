// Contract 1.2 suppression: protectTable, protectList and the audit.
// Every published result is checked by the brute-force checker of
// `testing/bruteForce.ts`, which shares no code with the rule.
import { describe, expect, it } from 'vitest'
import {
  auditLines,
  cell,
  CONTRACT_VERSION,
  findRecoverableCells,
  protectList,
  protectTable,
  SUPPRESSION_K,
  type Cell,
  type Line,
} from './index'
import { bruteForceCheck, listModel, tableModel } from './testing/bruteForce'

const k = SUPPRESSION_K
const v = cell.value
const hidden = cell.suppressed()

function checkTable(raw: number[][], residual?: number[]) {
  const t = protectTable(raw, residual ? { residual } : undefined)
  return { t, problems: bruteForceCheck(tableModel(raw, t, residual), k) }
}

function isHiddenCell(c: Cell): boolean {
  return c.state === 'suppressed' || c.state === 'partial_total'
}

/** A small seeded random source (mulberry32). For tests only. */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Many zeros and many small counts, as in a quiet week. */
function count(next: () => number): number {
  const p = next()
  if (p < 0.25) return 0
  if (p < 0.6) return 1 + Math.floor(next() * (k - 1))
  return k + Math.floor(next() * (31 - k))
}

describe('contract version', () => {
  it('is 1.3.0 (1.2 suppression with inequality lines)', () => {
    expect(CONTRACT_VERSION).toBe('1.3.0')
  })
})

describe('protectTable: the cases of review finding B1', () => {
  it('(a) never uses a zero as the complement', () => {
    const raw = [
      [0, 0, 20],
      [3, 2, 20],
      [10, 10, 20],
    ]
    const { t, problems } = checkTable(raw)
    expect(problems).toEqual([])
    expect(t.cells[0]![0]).toEqual(cell.zero())
    expect(t.cells[0]![1]).toEqual(cell.zero())
  })

  it('(b) does not let the grand total give away a hidden row total', () => {
    const { t, problems } = checkTable([
      [2, 2],
      [10, 10],
      [10, 10],
    ])
    expect(problems).toEqual([])
    expect(isHiddenCell(t.rowTotals[0]!)).toBe(true)
  })

  it('(c) protects a table of one row', () => {
    const raw = [[3, 12, 9, 20]]
    const { t, problems } = checkTable(raw)
    expect(problems).toEqual([])
    // One row: each column total is the cell itself, so it is hidden with it.
    t.cells[0]!.forEach((c, i) => expect(t.columnTotals[i]!.state === c.state).toBe(true))
  })

  it('(c) protects a table of one column', () => {
    const { problems } = checkTable([[3], [12], [9], [20]])
    expect(problems).toEqual([])
  })

  it('protects a table of one cell', () => {
    for (const n of [0, 1, 4, 5, 30]) expect(checkTable([[n]]).problems).toEqual([])
  })

  it('hides a total when its line has no other cell to hide', () => {
    // Row 0 has one non-zero cell, a 3. Only the row total can protect it.
    const { t, problems } = checkTable([
      [3, 0, 0],
      [10, 20, 30],
    ])
    expect(problems).toEqual([])
    expect(isHiddenCell(t.rowTotals[0]!)).toBe(true)
  })

  it('shows a hidden total as "at least" only when that figure is k or more', () => {
    const { t } = checkTable([
      [2, 2],
      [10, 10],
      [10, 10],
    ])
    for (const c of [...t.rowTotals, ...t.columnTotals, t.grandTotal]) {
      if (c.state === 'partial_total') expect(c.at_least).toBeGreaterThanOrEqual(k)
    }
  })
})

describe('protectTable: the smallest-other rule (M2, M17)', () => {
  it('hides the smallest other non-zero cell of the line', () => {
    const t = protectTable([[12, 3, 9, 20, 0]])
    expect(t.cells[0]!.map((c) => c.state)).toEqual(['value', 'suppressed', 'suppressed', 'value', 'zero'])
  })

  it('does not hide the largest cell, nor the total, when a smaller cell will do', () => {
    const t = protectTable([
      [40, 30, 20],
      [12, 3, 9],
      [8, 16, 6],
    ])
    expect(t.cells[0]!.every((c) => c.state === 'value')).toBe(true)
    expect(t.cells[1]![0]).toEqual(v(12))
    expect(t.cells[1]![2]).toEqual(hidden)
    expect(t.rowTotals.every((c) => c.state === 'value')).toBe(true)
    expect(t.grandTotal).toEqual(v(144))
  })
})

describe('protectTable: residual "not captured" column (S2)', () => {
  it('protects a small residual that a screen can work out as total minus parts', () => {
    // Row 0: 20 listed, 10 + 7 captured, 3 not captured.
    const residual = [3, 12]
    const { t, problems } = checkTable(
      [
        [10, 7],
        [20, 9],
      ],
      residual,
    )
    expect(problems).toEqual([])
    // Without protection, 20 - 10 - 7 = 3 would be on the screen.
    const row0 = [t.rowTotals[0]!, ...t.cells[0]!]
    expect(row0.some(isHiddenCell)).toBe(true)
  })

  it('leaves the residual open when it is k or more', () => {
    const { t, problems } = checkTable([[10, 7]], [58])
    expect(problems).toEqual([])
    expect(t.cells[0]).toEqual([v(10), v(7)])
    expect(t.rowTotals[0]).toEqual(v(75))
  })
})

describe('protectTable: property test against the brute-force checker', () => {
  it('leaves no recoverable cell in 4,000 random tables (1x1 to 5x6)', () => {
    const next = seeded(20261210)
    const failures: string[] = []
    for (let n = 0; n < 4000; n++) {
      const rows = 1 + Math.floor(next() * 5)
      const cols = 1 + Math.floor(next() * 6)
      const raw = Array.from({ length: rows }, () => Array.from({ length: cols }, () => count(next)))
      const residual = next() < 0.3 ? Array.from({ length: rows }, () => count(next)) : undefined
      const { t, problems } = checkTable(raw, residual)
      if (problems.length) failures.push(`${JSON.stringify({ raw, residual })}: ${JSON.stringify(problems)}`)
      t.cells.forEach((row, r) =>
        row.forEach((c, i) => {
          const n = raw[r]![i]!
          if (n === 0) expect(c).toEqual(cell.zero())
          if (c.state === 'value') expect(c.value).toBe(n)
        }),
      )
      if (failures.length >= 5) break
    }
    expect(failures).toEqual([])
  }, 120_000)
})

describe('protectList', () => {
  it('protects a list with its own total', () => {
    const raw = [12, 3, 9, 20]
    const l = protectList(raw)
    expect(l.parts.map((c) => c.state)).toEqual(['value', 'suppressed', 'suppressed', 'value'])
    expect(l.total).toEqual(v(44))
    expect(bruteForceCheck(listModel(raw, l), k)).toEqual([])
  })

  it('hides the total when no other part can be hidden', () => {
    const raw = [3, 0, 0]
    const l = protectList(raw)
    expect(l.parts).toEqual([hidden, cell.zero(), cell.zero()])
    expect(isHiddenCell(l.total)).toBe(true)
    expect(bruteForceCheck(listModel(raw, l), k)).toEqual([])
  })

  it('refuses when the total is published elsewhere and nothing else can be hidden', () => {
    expect(() => protectList([4, 1], { fixedTotal: true })).toThrow(RangeError)
    // 3 + 2 = 5: the two hidden parts are each from 1 to 4.
    expect(() => protectList([3, 2, 0], { fixedTotal: true })).toThrow(RangeError)
    // With two other parts the fixed total is safe.
    const l = protectList([3, 6, 7], { fixedTotal: true })
    expect(l.total).toEqual(v(16))
    expect(bruteForceCheck(listModel([3, 6, 7], l), k)).toEqual([])
  })

  it('protects a small residual', () => {
    const raw = [10, 7]
    const l = protectList(raw, { residual: 3 })
    expect(bruteForceCheck(listModel(raw, l, 3), k)).toEqual([])
  })

  it('leaves no recoverable cell in 2,000 random lists', () => {
    const next = seeded(42)
    const failures: string[] = []
    for (let n = 0; n < 2000; n++) {
      const raw = Array.from({ length: 1 + Math.floor(next() * 8) }, () => count(next))
      const residual = next() < 0.4 ? count(next) : undefined
      const l = protectList(raw, { residual })
      const problems = bruteForceCheck(listModel(raw, l, residual), k)
      if (problems.length) failures.push(`${JSON.stringify({ raw, residual })}: ${JSON.stringify(problems)}`)
    }
    expect(failures).toEqual([])
  })
})

describe('auditLines and findRecoverableCells (S1)', () => {
  it('finds a part that a not-captured residual gives away', () => {
    // 20 listed; 10 and 7 shown; C4 and C5 not captured: together 3.
    const line: Line = { name: 'row', parts: [v(10), v(7), cell.notCaptured(), cell.notCaptured()], total: v(20) }
    expect(findRecoverableCells([line])).toEqual(['row'])
    // A residual of 58 is k or more. It can be shown.
    expect(findRecoverableCells([{ ...line, total: v(75) }])).toEqual([])
  })

  it('finds a bounded pair', () => {
    // Two hidden cells that add up to 2 must both be 1.
    expect(findRecoverableCells([{ name: 'pair', parts: [v(10), hidden, hidden], total: v(12) }])).toEqual(['pair'])
    // They add up to 9: each is from 1 to 8. Not recoverable.
    expect(findRecoverableCells([{ name: 'pair', parts: [v(10), hidden, hidden], total: v(19) }])).toEqual([])
  })

  it('finds a cell that only several lines together give away', () => {
    // A 2x2 block: a + b = 9, c + d = 21, a + c = 8, b + d = 22, and the
    // grand total 30 fixes nothing new. With d published as 20, c = 1.
    const lines: Line[] = [
      { name: 'row 0', parts: [hidden, hidden], partIds: ['a', 'b'], total: v(9) },
      { name: 'row 1', parts: [hidden, v(20)], partIds: ['c', 'd'], total: v(21) },
      { name: 'column 0', parts: [hidden, hidden], partIds: ['a', 'c'], total: v(8) },
      { name: 'column 1', parts: [hidden, v(20)], partIds: ['b', 'd'], total: v(22) },
    ]
    const found = auditLines(lines)
    expect(found.map((f) => f.id).sort()).toEqual(['a', 'b', 'c'])
    expect(findRecoverableCells(lines)).toEqual(['row 0', 'row 1', 'column 0', 'column 1'])
  })

  it('finds a hidden cell that another file publishes', () => {
    const lines: Line[] = [
      { name: 'file 1', parts: [hidden, hidden], partIds: ['x', 'y'], total: v(30) },
      { name: 'file 2', parts: [v(12), v(5)], partIds: ['x', 'z'], total: v(17) },
    ]
    expect(auditLines(lines).map((f) => f.id)).toEqual(['x', 'y'])
  })

  it('uses a partial total as a lower bound only', () => {
    expect(findRecoverableCells([{ name: 'p', parts: [v(10), hidden], total: cell.partialTotal(10) }])).toEqual([])
  })

  it('gives the bounds of each hidden cell', () => {
    const [found] = auditLines([{ name: 'r', parts: [v(10), hidden, hidden], total: v(13) }])
    expect(found).toMatchObject({ lower: 1, upper: 2, reason: 'below_k' })
  })

  it('protectTable output passes the audit with cell ids', () => {
    const raw = [
      [0, 0, 20],
      [3, 2, 20],
      [10, 10, 20],
    ]
    const t = protectTable(raw)
    const id = (r: number, c: number) => `c${r}.${c}`
    const lines: Line[] = [
      ...t.cells.map((row, r) => ({
        name: `row ${r}`,
        parts: row,
        partIds: row.map((_, c) => id(r, c)),
        total: t.rowTotals[r]!,
        totalId: `R${r}`,
      })),
      ...t.columnTotals.map((total, c) => ({
        name: `column ${c}`,
        parts: t.cells.map((row) => row[c]!),
        partIds: t.cells.map((_, r) => id(r, c)),
        total,
        totalId: `C${c}`,
      })),
      { name: 'totals row', parts: t.columnTotals, partIds: t.columnTotals.map((_, c) => `C${c}`), total: t.grandTotal, totalId: 'G' },
      { name: 'totals column', parts: t.rowTotals, partIds: t.rowTotals.map((_, r) => `R${r}`), total: t.grandTotal, totalId: 'G' },
    ]
    expect(auditLines(lines)).toEqual([])
  })
})

describe('the brute-force checker itself', () => {
  const s = cell.suppressed()
  it('finds the leaks of the 1.1 output (review finding B1)', () => {
    // (b) 1.1 published the row total 4 as suppressed, and 44 - 20 - 20 = 4.
    const raw = [
      [2, 2],
      [10, 10],
      [10, 10],
    ]
    const old = {
      cells: [
        [s, s],
        [v(10), v(10)],
        [v(10), v(10)],
      ],
      rowTotals: [s, v(20), v(20)],
      columnTotals: [v(22), v(22)],
      grandTotal: v(44),
    }
    expect(bruteForceCheck(tableModel(raw, old), k).map((p) => p.name)).toContain('row total 0')
    // (a) 1.1 hid a zero as the complement.
    const rawA = [
      [0, 0, 20],
      [3, 2, 20],
      [10, 10, 20],
    ]
    const oldA = {
      cells: [
        [s, s, v(20)],
        [s, s, v(20)],
        [v(10), v(10), v(20)],
      ],
      rowTotals: [v(20), v(25), v(40)],
      columnTotals: [v(13), v(12), v(60)],
      grandTotal: v(85),
    }
    expect(bruteForceCheck(tableModel(rawA, oldA), k).length).toBeGreaterThan(0)
  })

  it('finds a small residual that a screen can work out', () => {
    const raw = [[10, 7]]
    const open = { cells: [[v(10), v(7)]], rowTotals: [v(20)], columnTotals: [v(10), v(7)], grandTotal: v(20) }
    expect(bruteForceCheck(tableModel(raw, open, [3]), k).map((p) => p.name)).toContain('residual 0')
  })
})
