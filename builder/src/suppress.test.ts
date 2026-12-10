import { describe, expect, it } from 'vitest'
import {
  auditLines,
  cell,
  protectList,
  protectTable,
  SuppressionError as ContractSuppressionError,
  tableLines,
  type Cell,
  type ProtectedTable,
} from '@council/contracts'
import { auditTable, protectTableAudited, SuppressionError, SuppressionPlan } from './suppress'

const states = (cells: Cell[][]) => cells.map((row) => row.map((c) => (c.state === 'value' ? c.value : c.state)))
const v = (n: number): Cell => cell.value(n)
const s = cell.suppressed

/**
 * The reviewer examples. Contract 1.2 `protectTable` is safe on each, and
 * the 1.1-style result (the cells that contract 1.1 gave, written out here)
 * is caught by `auditLines`.
 */
describe('the reviewer examples: the contract 1.2 helpers are safe, and auditLines catches the 1.1 leak', () => {
  it('example 1: a zero as complement', () => {
    const raw = [
      [0, 0, 20],
      [3, 2, 20],
      [10, 10, 20],
    ]
    const helper = protectTable(raw)
    expect(auditTable(raw, helper)).toEqual([])
    expect(bruteIfSmall(raw, helper)).toEqual([])
    // No zero is hidden, and 3 and 2 are hidden.
    helper.cells.forEach((row, r) => row.forEach((c, i) => raw[r]![i] === 0 && expect(c.state).toBe('zero')))
    expect(helper.cells[1]![0]!.state).toBe('suppressed')
    expect(helper.cells[1]![1]!.state).toBe('suppressed')

    // 1.1: the zeros of row 0 were the complements of 3 and 2.
    const old: ProtectedTable = {
      cells: [
        [s(), s(), v(20)],
        [s(), s(), v(20)],
        [v(10), v(10), v(20)],
      ],
      rowTotals: [v(20), v(25), v(40)],
      columnTotals: [v(13), v(12), v(60)],
      grandTotal: v(85),
    }
    expect(auditLines(tableLines(old)).length).toBeGreaterThan(0)
  })

  it('example 2: a suppressed row total and the grand total', () => {
    const raw = [
      [2, 2],
      [10, 10],
      [10, 10],
    ]
    const helper = protectTable(raw)
    expect(auditTable(raw, helper)).toEqual([])
    expect(bruteIfSmall(raw, helper)).toEqual([])
    // 1.1: the row total 4 was suppressed, but 44 - 20 - 20 gives it away.
    const old: ProtectedTable = {
      cells: [
        [s(), s()],
        [v(10), v(10)],
        [v(10), v(10)],
      ],
      rowTotals: [s(), v(20), v(20)],
      columnTotals: [v(22), v(22)],
      grandTotal: v(44),
    }
    expect(auditLines(tableLines(old)).map((f) => f.id)).toContain('table:row 0')
  })

  it('a table with one row or one column', () => {
    for (const raw of [[[3, 10, 12]], [[3], [10], [12]]]) {
      const helper = protectTable(raw)
      expect(auditTable(raw, helper)).toEqual([])
      expect(bruteIfSmall(raw, helper)).toEqual([])
    }
    // 1.1: one row, 3 hidden alone: 25 - 10 - 12 gives it away.
    const old: ProtectedTable = {
      cells: [[s(), v(10), v(12)]],
      rowTotals: [v(25)],
      columnTotals: [s(), v(10), v(12)],
      grandTotal: v(25),
    }
    expect(auditLines(tableLines(old)).length).toBeGreaterThan(0)
  })

  it('a bounded pair: two hidden cells of 1 to 4 that add up to 2', () => {
    const raw = [
      [1, 1, 10],
      [6, 7, 10],
    ]
    const helper = protectTable(raw)
    expect(auditTable(raw, helper)).toEqual([])
    expect(bruteIfSmall(raw, helper)).toEqual([])
    expect(auditLines(tableLines(OLD_PAIR)).map((f) => f.reason)).toContain('pinned')
  })

  it('protectList with a fixed total throws when the parts cannot be protected', () => {
    // 5 = 2 + 3: every part is below k whatever the reader tries.
    expect(() => protectList([2, 3], { fixedTotal: true })).toThrow(ContractSuppressionError)
  })

  it('the boundary leaves a table with nothing to hide as it is', () => {
    const raw = [
      [10, 20],
      [0, 30],
    ]
    expect(states(protectTableAudited(raw).cells)).toEqual([
      [10, 20],
      ['zero', 30],
    ])
  })
})

/** The brute-force reader on a table with 3 hidden inner cells or fewer (else the search is too long). */
function bruteIfSmall(raw: number[][], t: ProtectedTable): string[] {
  const hidden = t.cells.flat().filter((c) => c.state !== 'value' && c.state !== 'zero').length
  return hidden <= 3 ? bruteForceLeaks(raw, t) : []
}

/** The 1.1-style result of the bounded-pair example. */
const OLD_PAIR: ProtectedTable = {
  cells: [
    [s(), s(), v(10)],
    [v(6), v(7), v(10)],
  ],
  rowTotals: [v(12), v(23)],
  columnTotals: [v(7), v(8), v(20)],
  grandTotal: v(35),
}

describe('SuppressionPlan (the one boundary)', () => {
  it('uses the contract SuppressionError', () => {
    expect(SuppressionError).toBe(ContractSuppressionError)
  })

  it('hides a cross-file total when one part is small (the loop is needed)', () => {
    const plan = new SuppressionPlan()
    plan.figure('C3', 50, { locked: true, file: 'overview' })
    plan.figure('C8', 3, { locked: true, file: 'overview' })
    plan.figure('HO', 53, { file: 'overview' })
    plan.figure('HO', 53, { file: 'chain' })
    plan.line('handed over', ['C3', 'C8'], 'HO')
    const result = plan.protect()
    // 50 and a hidden part of 1 or more: "50+".
    expect(result.cell('HO')).toEqual(cell.partialTotal(50))
    expect(result.extraHidden).toEqual(['HO'])
  })

  it('throws when only locked counts could be hidden', () => {
    const plan = new SuppressionPlan()
    plan.figure('C1', 100, { locked: true, file: 'overview' })
    plan.figure('C3', 97, { locked: true, file: 'overview' })
    plan.figure('C4', 3, { locked: true, file: 'overview' })
    plan.line('outcomes', ['C3', 'C4'], 'C1')
    expect(() => plan.protect()).toThrow(SuppressionError)
  })

  it('treats a residual that is not captured as a cell', () => {
    // C1 = C3 + C5, C5 not captured with a raw count of 2: the reader can
    // compute it. It must be protected like a suppressed cell.
    const plan = new SuppressionPlan()
    plan.figure('C1', 20, { locked: true, file: 'overview' })
    plan.figure('C3', 18, { locked: true, file: 'overview' })
    plan.figure('C5', 2, { locked: true, notCaptured: true, file: 'overview' })
    plan.line('outcomes', ['C3', 'C5'], 'C1')
    expect(plan.audit().map((f) => f.id)).toEqual(['C5'])
    expect(() => plan.protect()).toThrow(SuppressionError)
  })

  it('uses a partial total only when the shown parts are k or more', () => {
    const plan = new SuppressionPlan()
    plan.figure('a', 3, { locked: true, file: 'x' })
    plan.figure('b', 40, { locked: true, file: 'x' })
    plan.figure('total', 43, { file: 'x' })
    plan.line('line', ['a', 'b'], 'total')
    expect(plan.protect().cell('total')).toEqual(cell.partialTotal(40))

    // 5 = 1 + 4: both parts are below k, so 5 gives away that each is small.
    // The total is hidden, and no part is shown: it is suppressed, never "0+".
    const two = new SuppressionPlan()
    two.figure('p', 1, { locked: true, file: 'x' })
    two.figure('q', 4, { locked: true, file: 'x' })
    two.figure('t', 5, { file: 'x' })
    two.line('small', ['p', 'q'], 't')
    const result = two.protect()
    expect(result.cell('t')).toEqual(cell.suppressed())
    expect(auditLines(two.contractLines())).toEqual([])
  })

  it('gives each figure one id in every line, so the audit links files', () => {
    const plan = new SuppressionPlan()
    plan.figure('C3', 40, { locked: true, file: 'overview' })
    plan.figure('C8', 3, { locked: true, file: 'overview' })
    plan.figure('HO', 43, { file: 'chain' })
    plan.line('C3 + C8', ['C3', 'C8'], 'HO')
    plan.list('zones', ['z1', 'z2'], [30, 13], 'HO', { files: ['zones'] })
    const lines = plan.contractLines()
    expect(lines.every((l) => l.partIds?.every((id) => typeof id === 'string') && typeof l.totalId === 'string')).toBe(true)
    const result = plan.protect()
    // The handed-over figure is hidden, and so a zone is hidden too.
    expect(result.cell('HO').state).not.toBe('value')
    expect([result.cell('z1').state, result.cell('z2').state]).toContain('suppressed')
    expect(auditLines(plan.contractLines())).toEqual([])
  })

  it('takes the first cells of a table from protectTable with the residual', () => {
    const plan = new SuppressionPlan()
    const ids = {
      cell: (r: number, c: number) => `t:${r}:${c}`,
      row: (r: number) => `t:row:${r}`,
      column: (c: number) => `t:col:${c}`,
      grand: 't:grand',
    }
    // Column 1 is not captured: 2 in each row is the residual of the row.
    const raw = [
      [20, 2, 10],
      [30, 2, 10],
    ]
    plan.table('t', raw, ids, { notCapturedColumns: [1] })
    const result = plan.protect()
    expect(result.cell('t:0:1')).toEqual(cell.notCaptured())
    expect(result.cell('t:col:1')).toEqual(cell.notCaptured())
    // The residual 2 + 2 = 4 must not be found from the totals.
    expect(auditLines(plan.contractLines())).toEqual([])
    // Something on the way from the grand total to the residual is hidden.
    expect(['t:grand', 't:col:0', 't:col:2'].some((id) => result.cell(id).state !== 'value')).toBe(true)
  })

  it('refuses a line that does not add up on raw counts', () => {
    const plan = new SuppressionPlan()
    plan.figure('a', 3)
    plan.figure('t', 4)
    expect(() => plan.line('bad', ['a'], 't')).toThrow(RangeError)
    expect(plan.line('optional', ['a'], 't', { optional: true })).toBe(false)
  })

  it('refuses a threshold below k', () => {
    expect(() => new SuppressionPlan(4)).toThrow(RangeError)
  })

  it('the loop hides the smallest open figure of the line as the complement, not the largest (SF-7)', () => {
    // Figures added one by one: no helper picks a complement, the loop does.
    const plan = new SuppressionPlan()
    plan.figure('T', 38, { locked: true, file: 'x' })
    plan.figure('a', 3, { file: 'x' })
    plan.figure('d', 20, { file: 'x' })
    plan.figure('c', 9, { file: 'x' })
    plan.figure('b', 6, { file: 'x' })
    plan.line('line', ['a', 'd', 'c', 'b'], 'T')
    const result = plan.protect()
    expect(result.cell('a')).toEqual(cell.suppressed())
    expect(result.extraHidden).toEqual(['b'])
    expect(result.cell('b')).toEqual(cell.suppressed())
    expect(result.cell('c')).toEqual(cell.value(9))
    expect(result.cell('d')).toEqual(cell.value(20))
  })

  it('a fixed figure keeps the cell it is given, and is never hidden or shown by the loop', () => {
    const plan = new SuppressionPlan()
    plan.fixed('E', cell.suppressed(), { file: 'trend' })
    plan.fixed('F', cell.value(12), { file: 'trend' })
    plan.figure('W', 40, { file: 'chain' })
    const result = plan.protect()
    expect(result.cell('E')).toEqual(cell.suppressed())
    expect(result.cell('F')).toEqual(cell.value(12))
    expect(result.cell('W')).toEqual(cell.value(40))
    expect(() => plan.line('raw line', ['F'], 'W')).toThrow(RangeError)
  })

  it('audits context lines with the plan: a fixed figure that a context line gives away fails closed', () => {
    const plan = new SuppressionPlan()
    plan.fixed('FT@E', cell.value(6))
    plan.context([
      {
        name: 'earlier wards',
        parts: [cell.suppressed(), cell.suppressed(), cell.value(5)],
        partIds: ['z1@E', 'z2@E', 'z3@E'],
        total: cell.value(6),
        totalId: 'FT@E',
      },
    ])
    expect(() => plan.protect()).toThrow(SuppressionError)
  })

  it('a forced figure stays hidden even when it is k or more, and is not shown again by the clean-up', () => {
    const plan = new SuppressionPlan()
    plan.figure('T', 40, { locked: true, file: 'x' })
    plan.figure('a', 10, { file: 'x' })
    plan.figure('b', 30, { file: 'x' })
    plan.line('line', ['a', 'b'], 'T')
    plan.forceHide('a')
    const result = plan.protect()
    expect(result.cell('a')).toEqual(cell.suppressed())
    expect(result.cell('b')).toEqual(cell.suppressed())
    expect(result.forcedHidden).toEqual(['a'])
    expect(auditLines(plan.contractLines())).toEqual([])
  })

  it('a prior (an exact figure of an earlier revision) is known to the reader while the figure is hidden', () => {
    // a = 10 was shown before. Hiding a now does not protect b = 3: the reader
    // still knows a = 10. So a is shown again and c is hidden instead.
    const plan = new SuppressionPlan()
    plan.figure('T', 43, { locked: true, file: 'x' })
    plan.figure('b', 3, { file: 'x' })
    plan.figure('a', 10, { file: 'x' })
    plan.figure('c', 30, { file: 'x' })
    plan.line('line', ['b', 'a', 'c'], 'T')
    plan.prior('a', cell.value(10))
    const result = plan.protect()
    expect(result.cell('a')).toEqual(cell.value(10))
    expect(result.cell('b')).toEqual(cell.suppressed())
    expect(result.cell('c')).toEqual(cell.suppressed())
    expect(auditLines(plan.contractLines())).toEqual([])
  })
})

/**
 * An independent check, not from the contract: enumerate every value that
 * each hidden cell of a small published table can take (the reader of
 * contract 1.2: a hidden cell is 1 or more, a partial total is at_least or
 * more) and check that none has a single possible value or only values
 * below k.
 */
function bruteForceLeaks(raw: number[][], t: ProtectedTable, k = 5): string[] {
  const w = raw[0]!.length
  const grand = raw.flat().reduce((a, b) => a + b, 0)
  // The reader does not know the grand total: allow values above it.
  const cap = Math.max(grand, k) + 4
  const domain = (c: Cell): number[] | null => {
    if (c.state === 'value' || c.state === 'zero') return null
    const lo = c.state === 'partial_total' ? Math.max(1, c.at_least) : 1
    return Array.from({ length: Math.max(0, cap + 1 - lo) }, (_, i) => lo + i)
  }
  const hidden: { r: number; c: number; values: number[] }[] = []
  raw.forEach((row, r) =>
    row.forEach((_, c) => {
      const d = domain(t.cells[r]![c]!)
      if (d) hidden.push({ r, c, values: d })
    }),
  )
  const seen = hidden.map(() => new Set<number>())
  const rowSeen = raw.map(() => new Set<number>())
  const colSeen = raw[0]!.map(() => new Set<number>())
  const grandSeen = new Set<number>()
  const fits = (total: Cell, sum: number) => {
    const d = domain(total)
    return d === null ? (total.state === 'value' ? total.value : 0) === sum : d.includes(sum)
  }
  const grid = raw.map((row) => [...row])
  const walk = (i: number) => {
    if (i === hidden.length) {
      const rows = grid.map((row) => row.reduce((a, b) => a + b, 0))
      const cols = Array.from({ length: w }, (_, c) => grid.reduce((a, row) => a + row[c]!, 0))
      const all = rows.reduce((a, b) => a + b, 0)
      if (!rows.every((sum, r) => fits(t.rowTotals[r]!, sum))) return
      if (!cols.every((sum, c) => fits(t.columnTotals[c]!, sum))) return
      if (!fits(t.grandTotal, all)) return
      hidden.forEach((x, j) => seen[j]!.add(grid[x.r]![x.c]!))
      rows.forEach((sum, r) => rowSeen[r]!.add(sum))
      cols.forEach((sum, c) => colSeen[c]!.add(sum))
      grandSeen.add(all)
      return
    }
    const x = hidden[i]!
    for (const value of x.values) {
      grid[x.r]![x.c] = value
      walk(i + 1)
    }
    grid[x.r]![x.c] = raw[x.r]![x.c]!
  }
  walk(0)
  const bad = (values: Set<number>) => values.size <= 1 || Math.max(...values) < k
  const isHidden = (c: Cell) => c.state === 'suppressed' || c.state === 'partial_total'
  const leaks = hidden.filter((_, j) => bad(seen[j]!)).map((x) => `cell ${x.r}:${x.c}`)
  t.rowTotals.forEach((c, r) => {
    if (isHidden(c) && bad(rowSeen[r]!)) leaks.push(`row ${r}`)
  })
  t.columnTotals.forEach((c, i) => {
    if (isHidden(c) && bad(colSeen[i]!)) leaks.push(`column ${i}`)
  })
  if (isHidden(t.grandTotal) && bad(grandSeen)) leaks.push('grand')
  return leaks
}

describe('the brute-force reader against the 1.2 helpers and the boundary', () => {
  it('finds no recoverable hidden figure in 200 random small tables', { timeout: 120_000 }, () => {
    let seed = 7
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const pool = [0, 0, 1, 2, 3, 4, 5, 6, 8, 11]
    const hiddenCount = (t: ProtectedTable) => t.cells.flat().filter((c) => c.state !== 'value' && c.state !== 'zero').length
    let checked = 0
    for (let n = 0; n < 200; n++) {
      const w = 2 + Math.floor(next() * 2)
      const raw = Array.from({ length: 2 }, () => Array.from({ length: w }, () => pool[Math.floor(next() * pool.length)]!))
      const helper = protectTable(raw)
      const guarded = protectTableAudited(raw)
      if (hiddenCount(helper) > 3 || hiddenCount(guarded) > 3) continue
      expect(bruteForceLeaks(raw, helper), `helper ${JSON.stringify(raw)}`).toEqual([])
      expect(bruteForceLeaks(raw, guarded), `boundary ${JSON.stringify(raw)}`).toEqual([])
      checked += 1
    }
    expect(checked).toBeGreaterThan(60)
  })

  it('finds the 1.1 leak that auditLines finds (the reader is not lax)', () => {
    const raw = [
      [1, 1, 10],
      [6, 7, 10],
    ]
    expect(bruteForceLeaks(raw, OLD_PAIR)).toEqual(['cell 0:0', 'cell 0:1'])
  })
})
