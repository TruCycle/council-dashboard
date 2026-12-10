import { describe, expect, it } from 'vitest'
import { findRecoverableCells, protectTable, type Cell } from '@council/contracts'
import { auditTable, protectTableAudited, SuppressionPlan, SuppressionError } from './suppress'

const states = (cells: Cell[][]) => cells.map((row) => row.map((c) => (c.state === 'value' ? c.value : c.state)))

describe('the reviewer examples: the contract helpers alone are not safe', () => {
  it('example 1: a zero as complement leaves 3 and 2 recoverable with protectTable', () => {
    const raw = [
      [0, 0, 20],
      [3, 2, 20],
      [10, 10, 20],
    ]
    const helper = protectTable(raw)
    // The contract check passes, but the table leaks.
    expect(findRecoverableCells(helperLines(helper))).toEqual([])
    expect(auditTable(raw, helper).length).toBeGreaterThan(0)

    const guarded = protectTableAudited(raw)
    expect(auditTable(raw, guarded)).toEqual([])
    // A zero is never hidden as a complement.
    guarded.cells.forEach((row, r) => row.forEach((c, i) => {
      if (raw[r]![i] === 0) expect(c.state).toBe('zero')
    }))
    expect(guarded.cells[1]![0]!.state).toBe('suppressed')
    expect(guarded.cells[1]![1]!.state).toBe('suppressed')
  })

  it('example 2: a suppressed row total is recovered from the grand total with protectTable', () => {
    const raw = [
      [2, 2],
      [10, 10],
      [10, 10],
    ]
    const helper = protectTable(raw)
    expect(auditTable(raw, helper).length).toBeGreaterThan(0)
    const guarded = protectTableAudited(raw)
    expect(auditTable(raw, guarded)).toEqual([])
  })

  it('protects a table with one row or one column', () => {
    for (const raw of [[[3, 10, 12]], [[3], [10], [12]]]) {
      expect(auditTable(raw, protectTable(raw)).length).toBeGreaterThan(0)
      expect(auditTable(raw, protectTableAudited(raw))).toEqual([])
    }
  })

  it('finds a bounded pair: two hidden cells of 1 to 4 that add up to 2', () => {
    const raw = [
      [1, 1, 10],
      [6, 7, 10],
    ]
    const helper = protectTable(raw)
    expect(auditTable(raw, helper).length).toBeGreaterThan(0)
    expect(auditTable(raw, protectTableAudited(raw))).toEqual([])
  })

  it('leaves a table with nothing to hide as it is', () => {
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

function helperLines(t: ReturnType<typeof protectTable>) {
  const lines = t.cells.map((row, r) => ({ name: `row ${r}`, parts: row, total: t.rowTotals[r]! }))
  const width = t.cells[0]?.length ?? 0
  for (let c = 0; c < width; c++) lines.push({ name: `col ${c}`, parts: t.cells.map((row) => row[c]!), total: t.columnTotals[c]! })
  return lines
}

describe('SuppressionPlan', () => {
  it('hides a cross-file total when one part is small (the loop is needed)', () => {
    const plan = new SuppressionPlan()
    plan.figure('C3', 50, { locked: true, file: 'overview' })
    plan.figure('C8', 3, { locked: true, file: 'overview' })
    plan.figure('HO', 53, { file: 'overview' })
    plan.figure('HO', 53, { file: 'chain' })
    plan.line('handed over', ['C3', 'C8'], 'HO')
    const result = plan.protect()
    expect(result.cell('HO').state).toBe('suppressed')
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
    expect(plan.audit()).toEqual(['C5'])
    expect(() => plan.protect()).toThrow(SuppressionError)
  })

  it('uses a partial total for a closing figure that only one file shows', () => {
    const plan = new SuppressionPlan()
    plan.figure('a', 3, { locked: true, file: 'x' })
    plan.figure('b', 40, { locked: true, file: 'x' })
    plan.figure('total', 43, { file: 'x' })
    plan.line('line', ['a', 'b'], 'total')
    const result = plan.protect()
    expect(result.cell('total')).toEqual({ state: 'partial_total', at_least: 40 })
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
})

/**
 * An independent check of the guard: enumerate every value that each hidden
 * cell of a small published table can take (the reader's view, as in the
 * header of suppress.ts) and check that none has a single possible value.
 */
function bruteForceLeaks(raw: number[][], t: ReturnType<typeof protectTable>, k = 5): string[] {
  const h = raw.length
  const w = raw[0]!.length
  const grand = raw.flat().reduce((a, b) => a + b, 0)
  // The reader does not know the grand total: allow values above it.
  const cap = Math.max(grand, k) + 4
  // The reader model of contract 1.2: a hidden cell is 1 or more.
  const domain = (_raw: number, c: Cell): number[] | null => {
    if (c.state === 'value' || c.state === 'zero') return null
    const lo = c.state === 'partial_total' ? Math.max(1, c.at_least) : 1
    return Array.from({ length: Math.max(0, cap + 1 - lo) }, (_, i) => lo + i)
  }
  const hidden: { r: number; c: number; values: number[] }[] = []
  raw.forEach((row, r) => row.forEach((n, c) => {
    const d = domain(n, t.cells[r]![c]!)
    if (d) hidden.push({ r, c, values: d })
  }))
  const seen = hidden.map(() => new Set<number>())
  const rowSeen = raw.map(() => new Set<number>())
  const colSeen = raw[0]!.map(() => new Set<number>())
  const fits = (total: Cell, rawTotal: number, sum: number) => {
    const d = domain(rawTotal, total)
    return d === null ? (total.state === 'value' ? total.value : 0) === sum : d.includes(sum)
  }
  const grid = raw.map((row) => [...row])
  const walk = (i: number) => {
    if (i === hidden.length) {
      const rows = grid.map((row) => row.reduce((a, b) => a + b, 0))
      const cols = Array.from({ length: w }, (_, c) => grid.reduce((a, row) => a + row[c]!, 0))
      const all = rows.reduce((a, b) => a + b, 0)
      if (!rows.every((s, r) => fits(t.rowTotals[r]!, raw[r]!.reduce((a, b) => a + b, 0), s))) return
      if (!cols.every((s, c) => fits(t.columnTotals[c]!, raw.reduce((a, row) => a + row[c]!, 0), s))) return
      if (!fits(t.grandTotal, grand, all)) return
      hidden.forEach((x, j) => seen[j]!.add(grid[x.r]![x.c]!))
      rows.forEach((s, r) => rowSeen[r]!.add(s))
      cols.forEach((s, c) => colSeen[c]!.add(s))
      return
    }
    const x = hidden[i]!
    for (const v of x.values) {
      grid[x.r]![x.c] = v
      walk(i + 1)
    }
    grid[x.r]![x.c] = raw[x.r]![x.c]!
  }
  walk(0)
  // Recoverable: no second value, or every value below k.
  const bad = (values: Set<number>) => values.size <= 1 || Math.max(...values) < k
  const leaks = hidden.filter((_, j) => bad(seen[j]!)).map((x) => `cell ${x.r}:${x.c}`)
  t.rowTotals.forEach((c, r) => { if (c.state === 'suppressed' && bad(rowSeen[r]!)) leaks.push(`row ${r}`) })
  t.columnTotals.forEach((c, i) => { if (c.state === 'suppressed' && bad(colSeen[i]!)) leaks.push(`column ${i}`) })
  void h
  return leaks
}

describe('the guard against a brute-force reader', () => {
  it('leaves no hidden cell with a single possible value in 200 random small tables', { timeout: 60_000 }, () => {
    let seed = 7
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const pool = [0, 0, 1, 2, 3, 4, 5, 6, 8, 11]
    let checked = 0
    let helperLeaks = 0
    for (let n = 0; n < 200; n++) {
      const h = 2
      const w = 2 + Math.floor(next() * 2)
      const raw = Array.from({ length: h }, () => Array.from({ length: w }, () => pool[Math.floor(next() * pool.length)]!))
      const guarded = protectTableAudited(raw)
      const hiddenCount = guarded.cells.flat().filter((c) => c.state !== 'value' && c.state !== 'zero').length
      if (hiddenCount > 3) continue
      expect(bruteForceLeaks(raw, guarded), JSON.stringify(raw)).toEqual([])
      if (bruteForceLeaks(raw, protectTable(raw)).length > 0) helperLeaks += 1
      checked += 1
    }
    expect(checked).toBeGreaterThan(60)
    // The contract helper alone leaks in some of the same tables.
    expect(helperLeaks).toBeGreaterThan(0)
  })
})
