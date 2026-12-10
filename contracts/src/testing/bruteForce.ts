/**
 * An independent checker of complementary suppression, for tests only.
 *
 * It shares no code with the suppression rule of `../index.ts`. It reads the
 * raw counts and the published cells, and it searches, value by value, for
 * other counts that agree with every published figure and every line. A
 * hidden figure is safe only when the search finds a second value for it and
 * a value of k or more.
 *
 * Hidden inner cells are searched from 1 to `bound` (a zero is never hidden).
 * A total is found from its parts. The search is exhaustive inside the bound,
 * so a "pinned" answer can be wrong only when the only other values are above
 * the bound. That makes the checker strict, never lax.
 */
import type { Cell } from '../index'

export interface BruteEntry {
  /** For a message. */
  name: string
  raw: number
  cell: Cell
  /** True for an inner cell (searched from 1 or 0 to the bound). False for a total. */
  inner: boolean
}

export interface BruteModel {
  entries: BruteEntry[]
  /** parts add up to total; each number is an index into `entries`. */
  equations: { parts: number[]; total: number }[]
}

export interface BruteProblem {
  name: string
  problem: string
}

const BIG = 1_000_000

interface Constraint {
  vars: number[]
  coefs: number[]
  offset: number
  lo: number
  hi: number
}

class Inconclusive extends Error {}

/**
 * Finds one assignment of the variables inside their domains that meets every
 * constraint, or null. Depth-first search. At each node the bounds of every
 * variable are narrowed from each constraint until nothing changes.
 */
function search(
  lo: number[],
  hi: number[],
  hint: number[],
  constraints: Constraint[],
  budget: { nodes: number },
  random?: () => number,
): number[] | null {
  const propagate = (low: number[], high: number[]): boolean => {
    for (let changed = true, rounds = 0; changed && rounds < 200; rounds++) {
      changed = false
      for (const c of constraints) {
        let min = c.offset
        let max = c.offset
        c.vars.forEach((u, i) => {
          const k = c.coefs[i]!
          min += k > 0 ? k * low[u]! : k * high[u]!
          max += k > 0 ? k * high[u]! : k * low[u]!
        })
        if (min > c.hi || max < c.lo) return false
        c.vars.forEach((u, i) => {
          const k = c.coefs[i]!
          const ownMin = k > 0 ? k * low[u]! : k * high[u]!
          const ownMax = k > 0 ? k * high[u]! : k * low[u]!
          // c.lo - (max - ownMax) <= k * x <= c.hi - (min - ownMin)
          const a = (c.lo - (max - ownMax)) / k
          const b = (c.hi - (min - ownMin)) / k
          const [l, h] = k > 0 ? [a, b] : [b, a]
          const nl = Math.max(low[u]!, Math.ceil(l - 1e-9))
          const nh = Math.min(high[u]!, Math.floor(h + 1e-9))
          if (nl > nh) {
            low[u] = nl
            high[u] = nh
            return
          }
          if (nl !== low[u] || nh !== high[u]) {
            low[u] = nl
            high[u] = nh
            changed = true
          }
        })
        if (c.vars.some((u) => low[u]! > high[u]!)) return false
      }
    }
    return true
  }

  const step = (low: number[], high: number[]): number[] | null => {
    if (!propagate(low, high)) return null
    let pick = -1
    for (let u = 0; u < low.length; u++) {
      if (low[u]! < high[u]! && (pick < 0 || high[u]! - low[u]! < high[pick]! - low[pick]!)) pick = u
    }
    if (pick < 0) return low.slice()
    const a = low[pick]!
    const b = high[pick]!
    // In a random restart, start near the hint at a random offset and side.
    const jitter = random ? Math.floor(random() * 7) - 3 : 0
    const start = Math.min(Math.max(hint[pick]! + jitter, a), b)
    const up = random ? random() < 0.5 : true
    for (let d = 0; start - d >= a || start + d <= b; d++) {
      for (const x of d === 0 ? [start] : up ? [start + d, start - d] : [start - d, start + d]) {
        if (x < a || x > b) continue
        if (--budget.nodes < 0) throw new Inconclusive('search budget spent')
        const l2 = low.slice()
        const h2 = high.slice()
        l2[pick] = x
        h2[pick] = x
        const found = step(l2, h2)
        if (found) return found
      }
    }
    return null
  }

  return step(lo.slice(), hi.slice())
}

function isHidden(c: Cell): boolean {
  return c.state === 'suppressed' || c.state === 'partial_total' || c.state === 'not_captured'
}

/** Returns every problem of the published cells. An empty list means safe. */
export function bruteForceCheck(model: BruteModel, k: number, bound = 60, nodes = 2_000_000): BruteProblem[] {
  const problems: BruteProblem[] = []
  const { entries, equations } = model

  // 1. Each cell on its own.
  for (const e of entries) {
    const c = e.cell
    if (c.state === 'value' && (c.value !== e.raw || c.value < k)) problems.push({ name: e.name, problem: `shows ${c.value}` })
    if (c.state === 'zero' && e.raw !== 0) problems.push({ name: e.name, problem: 'shows zero' })
    if (e.raw === 0 && c.state !== 'zero' && c.state !== 'not_captured') problems.push({ name: e.name, problem: 'hides a zero' })
    if (c.state === 'partial_total' && (c.at_least > e.raw || c.at_least < k)) {
      problems.push({ name: e.name, problem: `bad partial total ${c.at_least}` })
    }
    if (c.state === 'no_figure') problems.push({ name: e.name, problem: 'no figure in a count table' })
  }
  if (problems.length) return problems

  // 2. The variables: every hidden inner cell. A total is the sum of its parts.
  const varOf = new Map<number, number>()
  const lo: number[] = []
  const hi: number[] = []
  const hint: number[] = []
  entries.forEach((e, i) => {
    if (!e.inner || !isHidden(e.cell)) return
    varOf.set(i, lo.length)
    lo.push(e.cell.state === 'not_captured' ? 0 : e.cell.state === 'partial_total' ? e.cell.at_least : 1)
    hi.push(Math.max(bound, e.raw))
    hint.push(e.raw)
  })

  // Each entry as offset + sum of coef * variable.
  type Expr = { offset: number; coef: Map<number, number> }
  const expr = new Map<number, Expr>()
  entries.forEach((e, i) => {
    if (!e.inner) return
    const v = varOf.get(i)
    expr.set(i, v === undefined ? { offset: e.cell.state === 'value' ? e.cell.value : 0, coef: new Map() } : { offset: 0, coef: new Map([[v, 1]]) })
  })
  const defining = new Set<number>()
  for (let changed = true; changed; ) {
    changed = false
    equations.forEach((eq, n) => {
      if (expr.has(eq.total) || !eq.parts.every((p) => expr.has(p))) return
      const out: Expr = { offset: 0, coef: new Map() }
      for (const p of eq.parts) {
        const x = expr.get(p)!
        out.offset += x.offset
        for (const [v, c] of x.coef) out.coef.set(v, (out.coef.get(v) ?? 0) + c)
      }
      expr.set(eq.total, out)
      defining.add(n)
      changed = true
    })
  }
  if (expr.size !== entries.length) return [{ name: 'model', problem: 'a total has no parts' }]

  const constraintOf = (x: Expr, min: number, max: number): Constraint => {
    const vars = [...x.coef.entries()].filter(([, c]) => c !== 0)
    return { vars: vars.map(([v]) => v), coefs: vars.map(([, c]) => c), offset: x.offset, lo: min, hi: max }
  }
  const base: Constraint[] = []
  // What each published total says.
  entries.forEach((e, i) => {
    if (e.inner) return
    const x = expr.get(i)!
    const c = e.cell
    if (c.state === 'value') base.push(constraintOf(x, c.value, c.value))
    else if (c.state === 'zero') base.push(constraintOf(x, 0, 0))
    else if (c.state === 'suppressed') base.push(constraintOf(x, 1, BIG))
    else if (c.state === 'partial_total') base.push(constraintOf(x, c.at_least, BIG))
  })
  // Lines that do not define a total must still add up.
  equations.forEach((eq, n) => {
    if (defining.has(n)) return
    const diff: Expr = { offset: 0, coef: new Map() }
    const addExpr = (x: Expr, sign: number) => {
      diff.offset += sign * x.offset
      for (const [v, c] of x.coef) diff.coef.set(v, (diff.coef.get(v) ?? 0) + sign * c)
    }
    eq.parts.forEach((p) => addExpr(expr.get(p)!, 1))
    addExpr(expr.get(eq.total)!, -1)
    base.push(constraintOf(diff, 0, 0))
  })

  // The published figures must agree with the raw counts.
  if (!search(lo, hi, hint, base, { nodes })) return [{ name: 'model', problem: 'the true counts do not fit' }]

  // A solution that is found is checked by the search itself, so random
  // restarts with a small budget can only prove "exists". When they find
  // nothing, the full search decides.
  let seed = 1
  const random = () => {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
  const exists = (index: number, min: number, max: number): boolean => {
    const constraints = [...base, constraintOf(expr.get(index)!, min, max)]
    for (let restart = 0; restart < 40; restart++) {
      try {
        if (search(lo, hi, hint, constraints, { nodes: 3000 }, random)) return true
        return false // the search ended: no solution at all
      } catch (err) {
        if (!(err instanceof Inconclusive)) throw err
      }
    }
    return search(lo, hi, hint, constraints, { nodes }) !== null
  }

  for (let index = 0; index < entries.length; index++) {
    const e = entries[index]!
    if (!isHidden(e.cell)) continue
    try {
      if (e.cell.state === 'not_captured') {
        // A figure that a screen can work out. It must not be a small count.
        if (e.raw >= k || exists(index, k, BIG)) continue
        if (e.raw >= 1 || exists(index, 1, BIG)) problems.push({ name: e.name, problem: 'is known to be from 1 to k - 1' })
        continue
      }
      const other = exists(index, 0, e.raw - 1) || exists(index, e.raw + 1, BIG)
      if (!other) problems.push({ name: e.name, problem: `is pinned to ${e.raw}` })
      else if (e.raw < k && !exists(index, k, BIG)) problems.push({ name: e.name, problem: 'is known to be below k' })
    } catch (err) {
      if (err instanceof Inconclusive) problems.push({ name: e.name, problem: 'search did not finish' })
      else throw err
    }
  }
  return problems
}

/**
 * The model of a published table: the cells, the residual column (published
 * as not captured), the row and column totals and the grand total.
 */
export function tableModel(
  raw: number[][],
  published: { cells: Cell[][]; rowTotals: Cell[]; columnTotals: Cell[]; grandTotal: Cell },
  residual?: number[],
): BruteModel {
  const entries: BruteEntry[] = []
  const add = (name: string, value: number, cell: Cell, inner: boolean) => entries.push({ name, raw: value, cell, inner }) - 1
  const rows = raw.length
  const cols = raw[0]?.length ?? 0
  const cell: number[][] = raw.map((row, r) => row.map((n, c) => add(`cell ${r},${c}`, n, published.cells[r]![c]!, true)))
  const res = residual?.map((n, r) => add(`residual ${r}`, n, { state: 'not_captured' }, true))
  const rowSum = raw.map((row, r) => row.reduce((a, b) => a + b, 0) + (residual?.[r] ?? 0))
  const colSum = Array.from({ length: cols }, (_, c) => raw.reduce((a, row) => a + row[c]!, 0))
  const resSum = residual?.reduce((a, b) => a + b, 0) ?? 0
  const rowTotal = rowSum.map((n, r) => add(`row total ${r}`, n, published.rowTotals[r]!, false))
  const colTotal = colSum.map((n, c) => add(`column total ${c}`, n, published.columnTotals[c]!, false))
  const resTotal = residual ? add('residual total', resSum, { state: 'not_captured' }, false) : undefined
  const grand = add('grand total', rowSum.reduce((a, b) => a + b, 0), published.grandTotal, false)

  const equations: BruteModel['equations'] = []
  for (let r = 0; r < rows; r++) equations.push({ parts: [...cell[r]!, ...(res ? [res[r]!] : [])], total: rowTotal[r]! })
  for (let c = 0; c < cols; c++) equations.push({ parts: cell.map((row) => row[c]!), total: colTotal[c]! })
  if (res && resTotal !== undefined) equations.push({ parts: res, total: resTotal })
  equations.push({ parts: [...colTotal, ...(resTotal !== undefined ? [resTotal] : [])], total: grand })
  equations.push({ parts: rowTotal, total: grand })
  return { entries, equations }
}

/** The model of a published list: parts (and a residual) add up to the total. */
export function listModel(raw: number[], published: { parts: Cell[]; total: Cell }, residual?: number): BruteModel {
  const entries: BruteEntry[] = raw.map((n, i) => ({ name: `part ${i}`, raw: n, cell: published.parts[i]!, inner: true }))
  const parts = entries.map((_, i) => i)
  if (residual !== undefined) {
    parts.push(entries.length)
    entries.push({ name: 'residual', raw: residual, cell: { state: 'not_captured' }, inner: true })
  }
  const sum = raw.reduce((a, b) => a + b, 0) + (residual ?? 0)
  entries.push({ name: 'total', raw: sum, cell: published.total, inner: false })
  return { entries, equations: [{ parts, total: entries.length - 1 }] }
}
