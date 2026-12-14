/**
 * Contract v1 of the council dashboard.
 *
 * Every silo imports its types and constants from this file.
 * The contract is frozen. A change is a K0 pull request, and each silo is told.
 *
 * CHANGES IN 1.2.0 (complementary suppression; review findings B1, S1, S2, M2)
 * - `protectTable` treats the row totals, column totals and grand total as
 *   cells of the lines. A zero is never a complement. Tables of one row or one
 *   column are protected. When a line has no other non-zero cell to hide, its
 *   total is hidden (`partial_total` when the shown parts are k or more, else
 *   `suppressed`). It runs `auditLines` on its own result and throws a
 *   `SuppressionError` if a hidden figure can be recovered.
 * - `protectTable(raw, k)` still works. The second argument may now also be
 *   `{ k, residual }`: a residual is a count in a row total that is not
 *   published (for example C4 + C5, not captured). It is protected like a cell.
 * - New: `protectList` (one line, optional residual, optional fixed total),
 *   `auditLines` (bounds of each hidden figure across many lines),
 *   `assertNoRecoverableCells`, `tableLines`, `listLines`, `SuppressionError`.
 * - `findRecoverableCells` now uses `auditLines`. It finds a figure given away
 *   by several lines together, by a not-captured residual, or by a pair of
 *   hidden cells with a small sum. `Line` has optional `partIds` and `totalId`.
 * - Effect on callers: the same raw counts can give more hidden cells than in
 *   1.1. The Cell states and `cellFromCount` do not change.
 *
 * CHANGES IN 1.3.0 (review 4 BLK-1 and minor 1)
 * - `Line` has an optional `relation`: `'eq'` (the default, as in 1.2) or
 *   `'le'`: the parts add up to the total or less. A reader knows such facts
 *   from the published meanings (for example handed over <= listed in a
 *   ward). `auditLines` uses them in its bounds. A line with no relation is
 *   an equality, so 1.2 callers do not change.
 * - `auditLines` reports `inconsistent` for a line whose published figures
 *   disagree, also when every figure of the line is exact (for example a
 *   stage of 999 that is C1 of 412), and for lines that give one unpublished
 *   figure two values. Before 1.3 such lines were skipped.
 * - `CouncilData.comparisons[].figure` (optional): the id of the TruCycle
 *   figure that a comparison shows, so that an audit can link it to the same
 *   figure in other files (review 4 minor 2). See `COMPARISON_FIGURES`.
 *   A TruCycle cell that is not `no_figure` must have it.
 * - The relations ('le') that the builder and the web guard use, from the
 *   metric dictionary: C2 <= C1 and C7 <= C1 (each week); in each ward and
 *   in the unknown area, handed_over <= listed and recycling_point_use <=
 *   handed_over; the partners together <= b2c + b2b.
 *
 * CHANGES IN 1.4.0 (review 5 BLK-A)
 * - `Flows.category_groups` (optional; a 1.4 builder always writes it): the
 *   groups of categories and materials that link the outcomes table to the
 *   flows table. The category of an item can fix or narrow its material (for
 *   example White goods are metal), so a reader can learn that C3 + C8 of
 *   some categories is the flows of some materials. Each group is a
 *   connected part of the category and material pairs of the handed-over
 *   items of the week (the true data; no map is assumed, see D-39). Its
 *   `links` are the lines that hold:
 *   - `handed_over` (always): the C3 and C8 cells of the categories (outcomes
 *     rows) add up to the totals of the materials (flows rows);
 *   - `p2p`: the C3 cells of the categories add up to the p2p cells of the
 *     materials;
 *   - `partner_channels`: the C8 cells of the categories add up to the b2c,
 *     b2b and recycling point cells of the materials.
 *   Each line pair shares one sum that no file publishes (`no_figure`), so
 *   every audit (builder, web guard) can name the figures by their ids.
 * - `categoryGroups` makes the groups from the exchanges.
 * - A 1.3 file has no groups: the guard reads it as before.
 */

export const CONTRACT_VERSION = '1.4.0'

/** A count below this threshold is never published. */
export const SUPPRESSION_K = 5
/** The council position is hidden when fewer councils take part. */
export const MIN_COUNCILS_FOR_POSITION = 5
/** The accounts board is hidden when fewer accounts opted in. */
export const MIN_ACCOUNTS_FOR_BOARD = 20

// ---------------------------------------------------------------------------
// Cells: one published figure and its state
// ---------------------------------------------------------------------------

export type Cell =
  /** A count of SUPPRESSION_K or more. Always a count, never a rate. */
  | { state: 'value'; value: number }
  /** A real zero: the event is captured and nothing occurred. */
  | { state: 'zero' }
  /** The resident app does not record this event yet. */
  | { state: 'not_captured' }
  /** A count from 1 to SUPPRESSION_K - 1, or a cell hidden to protect one. */
  | { state: 'suppressed' }
  /** A total with a suppressed part. Shown as "22+". */
  | { state: 'partial_total'; at_least: number }
  /** No figure applies (for example a rate with a zero denominator). */
  | { state: 'no_figure' }

export const CELL_STATES = [
  'value',
  'zero',
  'not_captured',
  'suppressed',
  'partial_total',
  'no_figure',
] as const
export type CellState = (typeof CELL_STATES)[number]

export const cell = {
  value: (value: number): Cell => ({ state: 'value', value }),
  zero: (): Cell => ({ state: 'zero' }),
  notCaptured: (): Cell => ({ state: 'not_captured' }),
  suppressed: (): Cell => ({ state: 'suppressed' }),
  partialTotal: (atLeast: number): Cell => ({ state: 'partial_total', at_least: atLeast }),
  noFigure: (): Cell => ({ state: 'no_figure' }),
}

/** Makes the cell of one raw count. This is the primary suppression rule. */
export function cellFromCount(count: number, k: number = SUPPRESSION_K): Cell {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`A count must be a whole number of 0 or more: ${count}`)
  }
  if (!Number.isInteger(k) || k < SUPPRESSION_K) {
    throw new RangeError(`The threshold must be a whole number of ${SUPPRESSION_K} or more: ${k}`)
  }
  if (count === 0) return cell.zero()
  if (count < k) return cell.suppressed()
  return cell.value(count)
}

// ---------------------------------------------------------------------------
// Complementary suppression (contract 1.2)
// ---------------------------------------------------------------------------
//
// A line is a set of parts and the total that they add up to: a table row, a
// table column, the row or column of totals, or the wards of one measure
// against a count that a different file publishes. A reader can combine every
// published line. A line with relation 'le' (contract 1.3) says only that
// the parts add up to the total or less: a subset that a reader knows from
// the published meanings. So a hidden figure is safe only when no system of lines,
// with the known bounds of each cell, fixes it or shows that it is below k.
//
// What a reader knows of each cell:
// - value v, zero: exactly v, exactly 0.
// - suppressed: 1 or more (a zero is never hidden).
// - partial_total a: a or more (and 1 or more).
// - not_captured, no_figure: 0 or more.
//
// The audit finds, for each cell that is not exact, the smallest and the
// largest value that agree with every line (a small linear program for each
// group of connected lines). A cell is recoverable when:
// - suppressed or partial_total: the bounds are equal, or the largest value
//   is below k;
// - not_captured: the largest value is from 1 to k - 1 (a screen could work
//   out a small count, for example "not captured" = total minus parts).
//
// `protectTable` and `protectList` hide cells until the audit finds nothing,
// then run the audit again on what they return, and throw if it fails. Every
// silo that publishes or draws figures uses these helpers. No silo writes
// its own.

export interface Line {
  /** Where the line is, for an error message. */
  name: string
  parts: Cell[]
  total: Cell
  /**
   * Optional. The identity of each part. Cells with the same id are the same
   * figure, in this line, in another line or in another file. A part with no
   * id is a figure of this line only.
   */
  partIds?: readonly (string | undefined)[]
  /** Optional. The identity of the total, as for `partIds`. */
  totalId?: string
  /**
   * Optional (contract 1.3). `'eq'` (the default): the parts add up to the
   * total. `'le'`: the parts add up to the total or less (a subset: for
   * example the items of a ward that were handed over, against the items of
   * that ward that were listed).
   */
  relation?: LineRelation
}

export const LINE_RELATIONS = ['eq', 'le'] as const
export type LineRelation = (typeof LINE_RELATIONS)[number]

/** A hidden figure that a reader can find, or a set of lines that disagree. */
export interface RecoverableCell {
  /** The id of the cell, or `<line index>:<part index>` / `<line index>:total` when it has none. */
  id: string
  /** The names of the lines that hold the cell. */
  lines: string[]
  /** The smallest value that agrees with every line. */
  lower: number
  /** The largest value that agrees with every line. Null when there is no limit. */
  upper: number | null
  /**
   * pinned: only one value agrees. below_k: every value is below k.
   * inconsistent: no value agrees (the published figures disagree).
   */
  reason: 'pinned' | 'below_k' | 'inconsistent'
}

/** Thrown when figures cannot be protected, or a protected result fails the audit. */
export class SuppressionError extends RangeError {
  constructor(
    message: string,
    readonly findings: RecoverableCell[] = [],
  ) {
    super(message)
    this.name = 'SuppressionError'
  }
}

const EPS = 1e-9

/**
 * The bounds of each variable y >= 0 under A y = b. Two-phase simplex with
 * Bland's rule. The tables are small (tens of cells), so a dense tableau is
 * enough.
 */
class BoundsLp {
  readonly feasible: boolean
  private readonly rows: number[][]
  private readonly basis: number[]

  constructor(
    a: number[][],
    b: number[],
    private readonly n: number,
  ) {
    const m = a.length
    // Phase 1: one artificial variable for each row.
    const t = a.map((row, i) => {
      const sign = b[i]! < 0 ? -1 : 1
      const out = new Array<number>(n + m + 1).fill(0)
      row.forEach((x, j) => (out[j] = sign * x))
      out[n + i] = 1
      out[n + m] = sign * b[i]!
      return out
    })
    const basis = t.map((_, i) => n + i)
    const cost = Array.from({ length: n + m }, (_, j) => (j >= n ? -1 : 0))
    const value = BoundsLp.optimise(t, basis, cost, n + m)
    this.feasible = value !== null && value > -1e-7
    // Move the artificial variables out of the basis, or drop a redundant row.
    for (let i = t.length - 1; i >= 0; i--) {
      if (basis[i]! < n) continue
      const j = t[i]!.findIndex((x, col) => col < n && Math.abs(x) > EPS)
      if (j >= 0) BoundsLp.pivot(t, basis, i, j)
      else {
        t.splice(i, 1)
        basis.splice(i, 1)
      }
    }
    this.rows = t.map((row) => [...row.slice(0, n), row[n + m]!])
    this.basis = basis
  }

  /** The largest value of variable j, or Infinity. */
  max(j: number): number {
    return this.solve(j, 1)
  }

  /** The smallest value of variable j. */
  min(j: number): number {
    return -this.solve(j, -1)
  }

  private solve(j: number, sign: number): number {
    // Each solve starts from the basis that the last one ended on: every
    // basis of the table is feasible, so the optimum is the same, with fewer
    // pivots (contract 1.3: the inequality lines make the groups larger).
    const cost = new Array<number>(this.n).fill(0)
    cost[j] = sign
    const value = BoundsLp.optimise(this.rows, this.basis, cost, this.n)
    return value === null ? Infinity : value
  }

  private static pivot(t: number[][], basis: number[], r: number, c: number): void {
    const row = t[r]!
    const p = row[c]!
    for (let j = 0; j < row.length; j++) row[j]! /= p
    for (let i = 0; i < t.length; i++) {
      if (i === r) continue
      const f = t[i]![c]!
      if (Math.abs(f) <= EPS) continue
      const other = t[i]!
      for (let j = 0; j < row.length; j++) other[j]! -= f * row[j]!
    }
    basis[r] = c
  }

  /** Maximises cost . x from a feasible basis. Null when it has no limit. */
  private static optimise(t: number[][], basis: number[], cost: number[], cols: number): number | null {
    const rhs = (t[0]?.length ?? cols + 1) - 1
    const inBasis = new Array<boolean>(cols).fill(false)
    for (const j of basis) if (j < cols) inBasis[j] = true
    for (let guard = 0; guard < 10_000; guard++) {
      // Reduced costs.
      let enter = -1
      // Only the rows whose basic variable has a cost add to the reduced costs.
      const costed: number[] = []
      for (let i = 0; i < t.length; i++) if (cost[basis[i]!] !== 0) costed.push(i)
      for (let j = 0; j < cols && enter < 0; j++) {
        if (inBasis[j]) continue
        let d = cost[j]!
        for (const i of costed) d -= cost[basis[i]!]! * t[i]![j]!
        if (d > 1e-9) enter = j
      }
      if (enter < 0) return t.reduce((s, row, i) => s + cost[basis[i]!]! * row[rhs]!, 0)
      let leave = -1
      let best = Infinity
      for (let i = 0; i < t.length; i++) {
        const x = t[i]![enter]!
        if (x <= EPS) continue
        const ratio = t[i]![rhs]! / x
        if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i]! < basis[leave]!)) {
          best = ratio
          leave = i
        }
      }
      if (leave < 0) return null
      if (basis[leave]! < cols) inBasis[basis[leave]!] = false
      inBasis[enter] = true
      BoundsLp.pivot(t, basis, leave, enter)
    }
    throw new Error('The suppression audit did not converge')
  }
}

type Watch = 'protect' | 'small' | 'none'

interface AuditVar {
  id: string
  lo: number
  hi: number
  watch: Watch
  lines: Set<number>
  order: number
}

function domainOf(c: Cell): { lo: number; hi: number; watch: Watch } {
  switch (c.state) {
    case 'value':
      return { lo: c.value, hi: c.value, watch: 'none' }
    case 'zero':
      return { lo: 0, hi: 0, watch: 'none' }
    case 'suppressed':
      return { lo: 1, hi: Infinity, watch: 'protect' }
    case 'partial_total':
      return { lo: Math.max(1, c.at_least), hi: Infinity, watch: 'protect' }
    case 'not_captured':
      return { lo: 0, hi: Infinity, watch: 'small' }
    case 'no_figure':
      return { lo: 0, hi: Infinity, watch: 'none' }
  }
}

const WATCH_RANK: Record<Watch, number> = { none: 0, small: 1, protect: 2 }

/**
 * Finds every hidden figure that a reader can recover from the lines, alone
 * or together. Give `partIds` and `totalId` so that a figure that is in more
 * than one line (or file) is counted once.
 */
export function auditLines(lines: readonly Line[], k: number = SUPPRESSION_K): RecoverableCell[] {
  cellFromCount(0, k)
  const vars = new Map<string, AuditVar>()
  /** One equation for each line: sum coef * x = 0. An 'le' line has a slack figure of 0 or more. */
  const equations: Map<string, number>[] = []
  const slack = new Set<string>()

  lines.forEach((line, li) => {
    const relation = line.relation ?? 'eq'
    if (!(LINE_RELATIONS as readonly string[]).includes(relation)) {
      throw new RangeError(`Line ${line.name}: unknown relation ${JSON.stringify(relation)}`)
    }
    const coef = new Map<string, number>()
    const use = (c: Cell, id: string, sign: number) => {
      const d = domainOf(c)
      let v = vars.get(id)
      if (!v) {
        v = { id, lo: d.lo, hi: d.hi, watch: d.watch, lines: new Set(), order: vars.size }
        vars.set(id, v)
      } else {
        v.lo = Math.max(v.lo, d.lo)
        v.hi = Math.min(v.hi, d.hi)
        if (WATCH_RANK[d.watch] > WATCH_RANK[v.watch]) v.watch = d.watch
      }
      v.lines.add(li)
      coef.set(id, (coef.get(id) ?? 0) + sign)
    }
    line.parts.forEach((p, i) => use(p, line.partIds?.[i] ?? `${li}:${i}`, 1))
    use(line.total, line.totalId ?? `${li}:total`, -1)
    if (relation === 'le') {
      // parts - total + slack = 0, with slack >= 0: the parts are the total or less.
      const id = `\u0000slack ${li}`
      slack.add(id)
      vars.set(id, { id, lo: 0, hi: Infinity, watch: 'none', lines: new Set([li]), order: vars.size })
      coef.set(id, 1)
    }
    equations.push(coef)
  })

  const found = new Map<string, RecoverableCell>()
  /** Lines whose published figures disagree, when no hidden figure of them can carry the finding. */
  const badLines: { li: number; finding: RecoverableCell }[] = []
  const reportLine = (li: number) => {
    if (badLines.some((b) => b.li === li)) return
    const line = lines[li]!
    badLines.push({ li, finding: { id: line.totalId ?? `${li}:total`, lines: [line.name], lower: 0, upper: null, reason: 'inconsistent' } })
  }
  const report = (v: AuditVar, lower: number, upper: number, reason: RecoverableCell['reason']) => {
    found.set(v.id, {
      id: v.id,
      lines: [...v.lines].sort((a, b) => a - b).map((li) => lines[li]!.name),
      lower,
      upper: Number.isFinite(upper) ? upper : null,
      reason,
    })
  }
  const judge = (v: AuditVar, lower: number, upper: number) => {
    if (v.watch === 'protect') {
      if (lower === upper) report(v, lower, upper, 'pinned')
      else if (upper < k) report(v, lower, upper, 'below_k')
    } else if (v.watch === 'small' && upper >= 1 && upper < k) {
      report(v, lower, upper, lower === upper ? 'pinned' : 'below_k')
    }
  }

  // Cells whose value is fixed by their own states (for example a figure that
  // one file hides and another file shows).
  const unknown = [...vars.values()].filter((v) => v.lo < v.hi)
  for (const v of vars.values()) {
    if (v.lo > v.hi) report(v, v.lo, v.hi, 'inconsistent')
    else if (v.lo === v.hi) judge(v, v.lo, v.hi)
  }

  // Groups of unknowns that share a line.
  const parent = new Map(unknown.map((v) => [v.id, v.id]))
  const root = (id: string): string => {
    let r = id
    while (parent.get(r) !== r) r = parent.get(r)!
    parent.set(id, r)
    return r
  }
  equations.forEach((eq, li) => {
    const ids = [...eq.keys()].filter((id) => parent.has(id) && eq.get(id) !== 0)
    for (const id of ids.slice(1)) parent.set(root(id), root(ids[0]!))
    // A line of exact figures only: it must hold as it is (contract 1.3).
    if (ids.length === 0) {
      const sum = [...eq].reduce((a, [id, c]) => a + c * vars.get(id)!.lo, 0)
      if (Math.abs(sum) > 1e-9) reportLine(li)
    }
  })
  const groups = new Map<string, AuditVar[]>()
  for (const v of unknown) {
    const r = root(v.id)
    groups.set(r, [...(groups.get(r) ?? []), v])
  }

  for (const group of groups.values()) {
    const index = new Map(group.map((v, j) => [v.id, j]))
    const a: number[][] = []
    const b: number[] = []
    const rowLines: number[] = []
    for (const [li, eq] of equations.entries()) {
      if (![...eq.keys()].some((id) => index.has(id) && eq.get(id) !== 0)) continue
      rowLines.push(li)
      // sum coef * x = 0, with x = lo + y for an unknown and x fixed otherwise.
      const row = new Array<number>(group.length).fill(0)
      let rhs = 0
      for (const [id, c] of eq) {
        const v = vars.get(id)!
        const j = index.get(id)
        if (j !== undefined) row[j] = c
        rhs -= c * v.lo
      }
      a.push(row)
      b.push(rhs)
    }
    const lp = new BoundsLp(a, b, group.length)
    if (!lp.feasible) {
      const watched = group.filter((v) => v.watch !== 'none')
      for (const v of watched) report(v, v.lo, Infinity, 'inconsistent')
      // Only exact or unpublished figures disagree: report the lines (contract 1.3).
      if (watched.length === 0) rowLines.forEach(reportLine)
      continue
    }
    group.forEach((v, j) => {
      if (v.watch === 'none') return
      const upper = v.lo + lp.max(j)
      const up = Number.isFinite(upper) ? Math.floor(upper + 1e-7) : Infinity
      if (v.watch === 'small' && !(up < k)) return
      if (v.watch === 'protect' && !Number.isFinite(up)) return
      const lower = Math.ceil(v.lo + lp.min(j) - 1e-7)
      judge(v, lower, up)
    })
  }

  const order = (f: RecoverableCell) => vars.get(f.id)?.order ?? Infinity
  return [
    ...[...found.values()].sort((x, y) => order(x) - order(y)),
    ...badLines.sort((x, y) => x.li - y.li).map((b) => b.finding),
  ]
}

/**
 * Returns the names of the lines that hold a recoverable figure, in the order
 * of `lines`. It uses `auditLines`, so it finds a figure given away by one
 * line, by several lines together, by a not-captured residual, or by a pair
 * of hidden cells with a small sum.
 */
export function findRecoverableCells(lines: Line[], k: number = SUPPRESSION_K): string[] {
  const names = new Set(auditLines(lines, k).flatMap((f) => f.lines))
  return lines.map((l) => l.name).filter((name, i, all) => names.has(name) && all.indexOf(name) === i)
}

/** Throws a SuppressionError if a reader can recover a hidden figure. */
export function assertNoRecoverableCells(lines: readonly Line[], k: number = SUPPRESSION_K): void {
  const findings = auditLines(lines, k)
  if (findings.length) {
    const list = findings.map((f) => `${f.id} (${f.reason}, ${f.lower} to ${f.upper ?? 'no limit'})`).join(', ')
    throw new SuppressionError(`Hidden figures can be recovered: ${list}`, findings)
  }
}

// --- The protection rule ----------------------------------------------------

interface Entry {
  raw: number
  /** The total of at least one line. */
  total: boolean
  /** Published elsewhere as cellFromCount(raw). It cannot be hidden. */
  locked: boolean
  /** Not published: shown as not_captured. A screen may work it out. */
  residual: boolean
}

interface Model {
  entries: Entry[]
  lines: { name: string; parts: number[]; total: number }[]
}

function publishModel(model: Model, hidden: boolean[], k: number): Cell[] {
  return model.entries.map((e, i) => {
    if (e.residual) return cell.notCaptured()
    if (!hidden[i]) return cellFromCount(e.raw, k)
    if (e.raw >= k && e.total) {
      // "22+": the parts that are shown. Only when that figure is k or more.
      let atLeast = 0
      for (const line of model.lines) {
        if (line.total !== i) continue
        const shown = line.parts.reduce((s, p) => s + (hidden[p] || model.entries[p]!.residual ? 0 : model.entries[p]!.raw), 0)
        atLeast = Math.max(atLeast, shown)
      }
      if (atLeast >= k) return cell.partialTotal(atLeast)
    }
    return cell.suppressed()
  })
}

function modelLines(model: Model, cells: Cell[]): Line[] {
  return model.lines.map((line) => ({
    name: line.name,
    parts: line.parts.map((p) => cells[p]!),
    partIds: line.parts.map((p) => `e${p}`),
    total: cells[line.total]!,
    totalId: `e${line.total}`,
  }))
}

/**
 * Rule 1: a count from 1 to k - 1 is suppressed. A zero is never hidden.
 * Rule 2: while the audit finds a recoverable figure, one more cell is hidden:
 * the smallest non-zero open cell of a line where that figure is the only
 * unknown; else of any of its lines; else of any line. A total is hidden only
 * when no smaller cell will do. Rule 2 always ends: when every non-zero cell
 * of a table is hidden, no hidden figure has an upper limit.
 */
function protectModel(model: Model, k: number): Cell[] {
  const { entries, lines } = model
  const hidden = entries.map((e) => !e.residual && cellFromCount(e.raw, k).state === 'suppressed')
  const open = (i: number) => !hidden[i] && !entries[i]!.residual && !entries[i]!.locked && entries[i]!.raw > 0
  const better = (a: number, b: number) => {
    const ea = entries[a]!
    const eb = entries[b]!
    if (ea.raw !== eb.raw) return ea.raw < eb.raw
    if (ea.total !== eb.total) return !ea.total
    return a < b
  }
  const smallest = (candidates: number[]): number | undefined =>
    candidates.reduce<number | undefined>((best, i) => (best === undefined || better(i, best) ? i : best), undefined)
  const members = (line: Model['lines'][number]) => [...line.parts, line.total]
  const unknownIn = (line: Model['lines'][number]) => members(line).filter((i) => hidden[i] || entries[i]!.residual)

  for (let round = 0; round <= entries.length; round++) {
    const cells = publishModel(model, hidden, k)
    const findings = auditLines(modelLines(model, cells), k)
    if (findings.length === 0) {
      // Clean-up: show again each complement that is not needed, largest first.
      const extra = entries
        .map((e, i) => i)
        .filter((i) => hidden[i] && cellFromCount(entries[i]!.raw, k).state !== 'suppressed')
        .sort((a, b) => entries[b]!.raw - entries[a]!.raw || b - a)
      for (const i of extra) {
        hidden[i] = false
        if (auditLines(modelLines(model, publishModel(model, hidden, k)), k).length) hidden[i] = true
      }
      return publishModel(model, hidden, k)
    }
    const bad = findings.find((f) => f.reason === 'inconsistent')
    if (bad) throw new SuppressionError(`The raw counts disagree with their totals (${bad.lines.join(', ')})`, findings)
    // Fix first a figure that one line gives away on its own.
    const targets = findings.map((f) => Number(f.id.slice(1)))
    const linesOf = (t: number) => lines.filter((line) => members(line).includes(t))
    const singleOf = (t: number) => linesOf(t).filter((line) => unknownIn(line).length === 1)
    const target = targets.find((t) => singleOf(t).length > 0) ?? targets[0]!
    const own = linesOf(target)
    const choices = [singleOf(target), own, lines.filter((line) => unknownIn(line).length > 0), lines]
    let pick: number | undefined
    for (const group of choices) {
      pick = smallest(group.flatMap(members).filter((i) => i !== target && open(i)))
      if (pick !== undefined) break
    }
    if (pick === undefined) {
      throw new SuppressionError(
        `No cell is left to hide, and a hidden figure can be recovered (${findings[0]!.lines.join(', ')})`,
        findings,
      )
    }
    hidden[pick] = true
  }
  throw new SuppressionError('Complementary suppression did not end')
}

function readK(k: number | undefined): number {
  const out = k ?? SUPPRESSION_K
  cellFromCount(0, out)
  return out
}

function checkCount(n: number): number {
  cellFromCount(n)
  return n
}

export interface ProtectedTable {
  cells: Cell[][]
  /** Each row total includes the residual of the row, when there is one. */
  rowTotals: Cell[]
  columnTotals: Cell[]
  grandTotal: Cell
  /**
   * Only when a residual was given. The residual of each row and their total:
   * always `not_captured`. They are in the protection, so a screen that works
   * out "total minus parts" never finds a count from 1 to k - 1.
   */
  residual?: { cells: Cell[]; total: Cell }
}

export interface ProtectTableOptions {
  /** The threshold. SUPPRESSION_K or more. */
  k?: number
  /**
   * One raw count for each row that is in the row total but is not published
   * (for example C4 + C5, not captured). A screen can work it out as the row
   * total minus the parts, so it is protected like a cell.
   */
  residual?: readonly number[]
}

/** The lines of a protected table, with cell ids, for `auditLines`. */
export function tableLines(table: ProtectedTable, prefix = 'table'): Line[] {
  const rows = table.cells.length
  const cols = table.columnTotals.length
  const res = table.residual
  const id = (r: number, c: number) => `${prefix}:${r}.${c}`
  const lines: Line[] = []
  table.cells.forEach((row, r) => {
    lines.push({
      name: `${prefix} row ${r}`,
      parts: res ? [...row, res.cells[r]!] : row,
      partIds: [...row.map((_, c) => id(r, c)), ...(res ? [`${prefix}:${r}.residual`] : [])],
      total: table.rowTotals[r]!,
      totalId: `${prefix}:row ${r}`,
    })
  })
  for (let c = 0; c < cols; c++) {
    lines.push({
      name: `${prefix} column ${c}`,
      parts: table.cells.map((row) => row[c]!),
      partIds: Array.from({ length: rows }, (_, r) => id(r, c)),
      total: table.columnTotals[c]!,
      totalId: `${prefix}:column ${c}`,
    })
  }
  if (res) {
    lines.push({
      name: `${prefix} residual column`,
      parts: res.cells,
      partIds: res.cells.map((_, r) => `${prefix}:${r}.residual`),
      total: res.total,
      totalId: `${prefix}:residual`,
    })
  }
  lines.push({
    name: `${prefix} totals row`,
    parts: res ? [...table.columnTotals, res.total] : table.columnTotals,
    partIds: [...table.columnTotals.map((_, c) => `${prefix}:column ${c}`), ...(res ? [`${prefix}:residual`] : [])],
    total: table.grandTotal,
    totalId: `${prefix}:grand`,
  })
  lines.push({
    name: `${prefix} totals column`,
    parts: table.rowTotals,
    partIds: table.rowTotals.map((_, r) => `${prefix}:row ${r}`),
    total: table.grandTotal,
    totalId: `${prefix}:grand`,
  })
  return lines
}

/**
 * Makes the published cells of a table of raw counts, with its row totals,
 * column totals and grand total. Every total is a cell of the lines, so a
 * hidden figure cannot be found from any published total. A table of one row
 * or one column is protected also.
 *
 * Throws a SuppressionError if the result fails the audit (this is a fault).
 * The second argument may be the threshold (the 1.1 form) or the options.
 */
export function protectTable(raw: number[][], options: number | ProtectTableOptions = {}): ProtectedTable {
  const opts = typeof options === 'number' ? { k: options } : options
  const k = readK(opts.k)
  const width = raw[0]?.length ?? 0
  if (raw.some((row) => row.length !== width)) throw new RangeError('Rows have different lengths')
  const residual = opts.residual
  if (residual && residual.length !== raw.length) throw new RangeError('Give one residual for each row')
  raw.forEach((row) => row.forEach(checkCount))
  residual?.forEach(checkCount)

  const entries: Entry[] = []
  const add = (n: number, total: boolean, isResidual = false) =>
    entries.push({ raw: n, total, locked: false, residual: isResidual }) - 1
  const cellIx = raw.map((row) => row.map((n) => add(n, false)))
  const resIx = residual?.map((n) => add(n, false, true))
  const rowSums = raw.map((row, r) => row.reduce((a, b) => a + b, 0) + (residual?.[r] ?? 0))
  const colSums = Array.from({ length: width }, (_, c) => raw.reduce((a, row) => a + row[c]!, 0))
  const resSum = residual?.reduce((a, b) => a + b, 0) ?? 0
  const rowIx = rowSums.map((n) => add(n, true))
  const colIx = colSums.map((n) => add(n, true))
  const resTotalIx = residual ? add(resSum, true, true) : undefined
  const grandIx = add(rowSums.reduce((a, b) => a + b, 0), true)

  const lines: Model['lines'] = []
  raw.forEach((_, r) =>
    lines.push({ name: `row ${r}`, parts: [...cellIx[r]!, ...(resIx ? [resIx[r]!] : [])], total: rowIx[r]! }),
  )
  for (let c = 0; c < width; c++) lines.push({ name: `column ${c}`, parts: cellIx.map((row) => row[c]!), total: colIx[c]! })
  if (resIx && resTotalIx !== undefined) lines.push({ name: 'residual column', parts: resIx, total: resTotalIx })
  lines.push({ name: 'totals row', parts: [...colIx, ...(resTotalIx !== undefined ? [resTotalIx] : [])], total: grandIx })
  lines.push({ name: 'totals column', parts: rowIx, total: grandIx })

  const cells = protectModel({ entries, lines }, k)
  const table: ProtectedTable = {
    cells: cellIx.map((row) => row.map((i) => cells[i]!)),
    rowTotals: rowIx.map((i) => cells[i]!),
    columnTotals: colIx.map((i) => cells[i]!),
    grandTotal: cells[grandIx]!,
  }
  if (resIx && resTotalIx !== undefined) {
    table.residual = { cells: resIx.map((i) => cells[i]!), total: cells[resTotalIx]! }
  }
  // The final audit reads only what is returned.
  assertNoRecoverableCells(tableLines(table), k)
  return table
}

export interface ProtectedList {
  parts: Cell[]
  /** The total of the parts and the residual. */
  total: Cell
  /** Only when a residual was given. Always `not_captured`. */
  residual?: Cell
}

export interface ProtectListOptions {
  /** The threshold. SUPPRESSION_K or more. */
  k?: number
  /** A raw count in the total that is not published (see ProtectTableOptions). */
  residual?: number
  /**
   * True when another file publishes the total as cellFromCount(total). The
   * total then cannot be hidden, and the call throws when the parts alone
   * cannot be protected.
   */
  fixedTotal?: boolean
}

/** The line of a protected list, with ids, for `auditLines`. */
export function listLines(list: ProtectedList, prefix = 'list'): Line[] {
  const ids = list.parts.map((_, i) => `${prefix}:${i}`)
  return [
    {
      name: prefix,
      parts: list.residual ? [...list.parts, list.residual] : list.parts,
      partIds: list.residual ? [...ids, `${prefix}:residual`] : ids,
      total: list.total,
      totalId: `${prefix}:total`,
    },
  ]
}

/**
 * Makes the published cells of a list of raw counts and their total (one
 * line). The same rules and the same final audit as `protectTable`.
 */
export function protectList(raw: readonly number[], options: ProtectListOptions = {}): ProtectedList {
  const k = readK(options.k)
  raw.forEach(checkCount)
  if (options.residual !== undefined) checkCount(options.residual)
  const sum = raw.reduce((a, b) => a + b, 0) + (options.residual ?? 0)
  const entries: Entry[] = raw.map((n) => ({ raw: n, total: false, locked: false, residual: false }))
  const parts = entries.map((_, i) => i)
  if (options.residual !== undefined) {
    parts.push(entries.length)
    entries.push({ raw: options.residual, total: false, locked: false, residual: true })
  }
  entries.push({ raw: sum, total: true, locked: options.fixedTotal === true, residual: false })
  const totalIx = entries.length - 1
  const cells = protectModel({ entries, lines: [{ name: 'list', parts, total: totalIx }] }, k)
  const list: ProtectedList = { parts: raw.map((_, i) => cells[i]!), total: cells[totalIx]! }
  if (options.residual !== undefined) list.residual = cell.notCaptured()
  assertNoRecoverableCells(listLines(list), k)
  return list
}

// ---------------------------------------------------------------------------
// Counts C1 to C8
// ---------------------------------------------------------------------------

export const COUNT_IDS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'] as const
export type CountId = (typeof COUNT_IDS)[number]

export const COUNT_LABELS: Record<CountId, string> = {
  C1: 'Listed',
  C2: 'Passed reuse check',
  C3: 'Handed over (recorded)',
  C4: 'Referred to council service',
  C5: 'Stayed with owner',
  C6: 'Still open',
  C7: 'Matched',
  C8: 'Handed over via partner route',
}

/** Each listed item has exactly one of these outcomes. C2 and C7 are stages. */
export const OUTCOME_COUNT_IDS = ['C3', 'C4', 'C5', 'C6', 'C8'] as const
export type OutcomeCountId = (typeof OUTCOME_COUNT_IDS)[number]

/** Sum rule: C3 + C4 + C5 + C6 + C8 = C1, on raw counts before suppression. */
export function sumRuleHolds(raw: Record<'C1' | OutcomeCountId, number>): boolean {
  const all = [raw.C1, ...OUTCOME_COUNT_IDS.map((id) => raw[id])]
  if (all.some((n) => !Number.isInteger(n) || n < 0)) return false
  return OUTCOME_COUNT_IDS.reduce((sum, id) => sum + raw[id], 0) === raw.C1
}

// ---------------------------------------------------------------------------
// Fixed lists
// ---------------------------------------------------------------------------

export const EXCHANGE_CHANNELS = ['p2p', 'b2c', 'b2b', 'recycling_point'] as const
export type ExchangeChannel = (typeof EXCHANGE_CHANNELS)[number]

export const CHANNEL_LABELS: Record<ExchangeChannel, string> = {
  p2p: 'Resident to resident',
  b2c: 'Business to resident',
  b2b: 'Business to business',
  recycling_point: 'Recycling point',
}

/** Provisional list. Owner decision D-39 can change it in contract v2. */
export const MATERIAL_TYPES = [
  'furniture',
  'electricals',
  'textiles',
  'wood',
  'metal',
  'plastics',
  'mixed',
  'other',
] as const
export type MaterialType = (typeof MATERIAL_TYPES)[number]

export const ACTOR_CLASSES = ['resident', 'business', 'partner'] as const
export type ActorClass = (typeof ACTOR_CLASSES)[number]

export const ZONE_MEASURES = [
  'listed',
  'handed_over',
  'flytipping_reports',
  'recycling_point_use',
] as const
export type ZoneMeasure = (typeof ZONE_MEASURES)[number]

/** Used when an event has no ward. Shown as "Area not known". */
export const UNKNOWN_ZONE = 'unknown'

export type SourceKind = 'trucycle' | 'council_upload'

// ---------------------------------------------------------------------------
// Reporting events: the input of the builder
// ---------------------------------------------------------------------------

export const EVENT_TYPES = [
  'item.listed',
  'item.check_passed',
  'item.check_failed',
  'item.matched',
  'handover.recorded',
  'handover.refused',
  'item.withdrawn',
  'item.expired',
  'recycling_point.used',
  'flytipping.reported',
] as const
export type EventType = (typeof EVENT_TYPES)[number]

export interface ReportingEvent {
  event_id: string
  type: EventType
  /** UTC, ISO 8601. The week comes from this time, not from the write time. */
  occurred_at: string
  council_id: string
  /** Ward code, or null when the area is not known. Never an address. */
  zone_code: string | null
  /** Opaque id. Null for events with no item (fly-tipping report). */
  item_id: string | null
  actor_class: ActorClass
  /** Set when a partner organisation takes part. */
  partner_org_id?: string
  /** Set on handover.recorded and recycling_point.used. */
  channel?: ExchangeChannel
  /** True when a handover used a donation, drop-off or partner-shop route. */
  partner_route?: boolean
  material?: MaterialType
  category?: string
}

// ---------------------------------------------------------------------------
// Snapshot files: the output of the builder, the input of the web app
// ---------------------------------------------------------------------------

export const SNAPSHOT_FILES = [
  'manifest.json',
  'overview.json',
  'outcomes.json',
  'funnel.json',
  'flows.json',
  'zones.json',
  'flytipping.json',
  'chain.json',
  'leaderboard.json',
  'council-data.json',
  'exports.json',
  'operations.json',
] as const
export type SnapshotFile = (typeof SNAPSHOT_FILES)[number]

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

function assertSafeId(kind: string, id: string): void {
  if (!SAFE_ID.test(id)) throw new RangeError(`Bad ${kind}: ${JSON.stringify(id)}`)
}

/** `snapshots/<council>/<snapshot>/<file>`. The Worker adds the council. */
export function snapshotPath(councilId: string, snapshotId: string, file: SnapshotFile): string {
  assertSafeId('council id', councilId)
  assertSafeId('snapshot id', snapshotId)
  if (!SNAPSHOT_FILES.includes(file)) throw new RangeError(`Bad snapshot file: ${file}`)
  return `snapshots/${councilId}/${snapshotId}/${file}`
}

/** The list of snapshots of one council. */
export function snapshotIndexPath(councilId: string): string {
  assertSafeId('council id', councilId)
  return `snapshots/${councilId}/index.json`
}

export function boundaryPath(councilId: string, boundaryVersion: string): string {
  assertSafeId('council id', councilId)
  assertSafeId('boundary version', boundaryVersion)
  return `boundaries/${councilId}/${boundaryVersion}.geojson`
}

/** `2026-12-07-r1`: the Monday of the listing week and the revision. */
export function snapshotId(weekStart: string, revision: number): string {
  if (!isMonday(weekStart)) throw new RangeError(`A week starts on a Monday: ${weekStart}`)
  if (!Number.isInteger(revision) || revision < 1) throw new RangeError(`Bad revision: ${revision}`)
  return `${weekStart}-r${revision}`
}

/** True when the text is a real calendar date that is a Monday. */
export function isMonday(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const time = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(time)) return false
  const parsed = new Date(time)
  return parsed.toISOString().slice(0, 10) === date && parsed.getUTCDay() === 1
}

export interface SnapshotIndex {
  council_id: string
  /** Newest first. */
  snapshots: { snapshot_id: string; week_start: string; revision: number; published_at: string }[]
}

export interface Manifest {
  contract_version: string
  council: { id: string; name: string }
  snapshot_id: string
  /** Monday 00:00 Europe/London of the listing week, as a date. */
  week_start: string
  cutoff_at: string
  published_at: string
  next_snapshot_at: string
  method_version: string
  boundary_version: string
  suppression_k: number
  /** True for every snapshot until the owner opens Gate B. */
  synthetic: boolean
  revision: number
  revision_note?: string
  files: SnapshotFile[]
}

export interface Rate {
  numerator: Cell
  denominator: Cell
  /** Null when the denominator is zero or a part is not published. */
  percent: number | null
}

export interface Overview {
  counts: Record<CountId, Cell>
  previous_week: Record<CountId, Cell> | null
  rates: { pass: Rate; peer_handover: Rate; overall_handover: Rate }
}

export interface OutcomeRow {
  /** Item category, or "All categories" on the total row. */
  category: string
  listed: Cell
  outcomes: Record<OutcomeCountId, Cell>
}

export interface Outcomes {
  rows: OutcomeRow[]
  total: OutcomeRow
}

export interface Funnel {
  stages: { count_id: CountId; cell: Cell }[]
}

export interface Flows {
  by_channel: { channel: ExchangeChannel; exchanges: Cell }[]
  by_material: {
    material: MaterialType
    by_channel: Record<ExchangeChannel, Cell>
    total: Cell
  }[]
  frequency: { week_start: string; exchanges: Cell }[]
  /** Contract 1.4: the category and material groups of the week (see `categoryGroups`). Not in a 1.3 file. */
  category_groups?: CategoryGroup[]
}

/** The lines that link a group of categories to a group of materials (contract 1.4). */
export const CATEGORY_GROUP_LINKS = ['handed_over', 'p2p', 'partner_channels'] as const
export type CategoryGroupLink = (typeof CATEGORY_GROUP_LINKS)[number]

/**
 * A group of categories (labels of `outcomes.rows`) and materials (of
 * `flows.by_material`): every handed-over item of the categories has one of
 * the materials, and every handed-over item of the materials has one of the
 * categories. `links` says which lines hold (see CHANGES IN 1.4.0).
 */
export interface CategoryGroup {
  /** Sorted. */
  categories: string[]
  /** In the order of MATERIAL_TYPES. */
  materials: MaterialType[]
  /** In the order of CATEGORY_GROUP_LINKS. Always has `handed_over`. */
  links: CategoryGroupLink[]
}

/** One kind of handed-over item and how many there are (default 1). */
export interface ExchangeFact {
  category: string
  material: MaterialType
  channel: ExchangeChannel
  outcome: 'C3' | 'C8'
  count?: number
}

/**
 * The category groups of the exchanges of a week: the connected parts of the
 * pairs (category, material) with a count above 0. Groups are sorted by their
 * first category. `p2p` and `partner_channels` are linked when, in the group,
 * the C3 items are as many as the p2p items (then C8 is the other channels).
 * A group is a fact of the data, not of a map: a category with two materials
 * in the week joins the groups of both.
 */
export function categoryGroups(exchanges: readonly ExchangeFact[]): CategoryGroup[] {
  const parent = new Map<string, string>()
  const root = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r)!
    parent.set(x, r)
    return r
  }
  const node = (x: string) => {
    if (!parent.has(x)) parent.set(x, x)
    return x
  }
  const used = exchanges.filter((e) => {
    const n = e.count ?? 1
    if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`Bad exchange count: ${n}`)
    return n > 0
  })
  for (const e of used) {
    const a = root(node(`c\u0000${e.category}`))
    const b = root(node(`m\u0000${e.material}`))
    if (a !== b) parent.set(b, a)
  }
  const groups = new Map<string, { categories: Set<string>; materials: Set<MaterialType>; c3: number; p2p: number; c8: number; other: number }>()
  for (const e of used) {
    const key = root(`c\u0000${e.category}`)
    const g = groups.get(key) ?? { categories: new Set<string>(), materials: new Set<MaterialType>(), c3: 0, p2p: 0, c8: 0, other: 0 }
    const n = e.count ?? 1
    g.categories.add(e.category)
    g.materials.add(e.material)
    if (e.outcome === 'C3') g.c3 += n
    else g.c8 += n
    if (e.channel === 'p2p') g.p2p += n
    else g.other += n
    groups.set(key, g)
  }
  return [...groups.values()]
    .map((g) => ({
      categories: [...g.categories].sort(),
      materials: MATERIAL_TYPES.filter((m) => g.materials.has(m)),
      links: CATEGORY_GROUP_LINKS.filter((l) => l === 'handed_over' || (l === 'p2p' ? g.c3 === g.p2p : g.c8 === g.other)),
    }))
    .sort((a, b) => (a.categories[0]! < b.categories[0]! ? -1 : a.categories[0]! > b.categories[0]! ? 1 : 0))
}

export interface ZoneRow {
  zone_code: string
  name: string
  measures: Record<ZoneMeasure, Cell>
}

export interface Zones {
  layer: 'ward'
  boundary_version: string
  zones: ZoneRow[]
  /** Events with no ward. Shown under the map, never on it. */
  unknown_area: Record<ZoneMeasure, Cell>
}

/** A figure that a council uploaded. Never added to a TruCycle count. */
export interface CouncilFigure {
  label: string
  value: number
  unit: string
  source: 'council_upload'
  upload_id: string
  version: number
}

export interface FlyTipping {
  reports_by_zone: { zone_code: string; name: string; reports: Cell }[]
  trend: { week_start: string; reports: Cell }[]
  /** Null when the council uploaded no clearance data. */
  clearance: CouncilFigure[] | null
}

export interface Chain {
  stages: { id: string; label: string; cell: Cell; source: SourceKind }[]
  patterns: { id: string; label: string; cell: Cell }[]
}

export interface RankRow {
  rank: number
  /** A ward name, or a code name for a partner organisation. */
  label: string
  measures: Record<'listed' | 'handed_over', Cell>
  /** A rate is never a Cell. Its parts are cells and follow suppression. */
  handover_rate: Rate
}

export const ACCOUNT_BANDS = ['1 to 4', '5 to 9', '10 to 19', '20 or more'] as const
export type AccountBand = (typeof ACCOUNT_BANDS)[number]

export interface Leaderboard {
  /** Null when fewer than MIN_COUNCILS_FOR_POSITION councils take part. */
  council_position: { position: number; of: number; quartile: 1 | 2 | 3 | 4 } | null
  zones: RankRow[]
  partners: RankRow[]
  accounts: {
    /** False until owner decision D-35 and the DPIA. */
    enabled: boolean
    /** Null when the board is off or below MIN_ACCOUNTS_FOR_BOARD. */
    rows: { rank: number; code_name: string; band: AccountBand }[] | null
  }
}

// ---------------------------------------------------------------------------
// Council uploads
// ---------------------------------------------------------------------------

export const UPLOAD_DATASETS = [
  'bulky_waste_collections',
  'flytipping_clearance',
  'reuse_shop_tonnage',
] as const
export type UploadDataset = (typeof UPLOAD_DATASETS)[number]

/** The exact header row of each CSV template. */
export const UPLOAD_TEMPLATES: Record<UploadDataset, readonly string[]> = {
  bulky_waste_collections: ['period_start', 'period_end', 'zone_code', 'collections', 'items_collected'],
  flytipping_clearance: ['period_start', 'period_end', 'zone_code', 'incidents_reported', 'incidents_cleared'],
  reuse_shop_tonnage: ['period_start', 'period_end', 'site', 'tonnes_received', 'tonnes_reused'],
}

export const UPLOAD_MAX_BYTES = 1_048_576

/** A cell that starts with one of these is refused (spreadsheet formula). */
export const FORMULA_PREFIXES = ['=', '+', '-', '@'] as const

export function isFormulaCell(text: string): boolean {
  // A leading tab or carriage return is also a formula trigger in spreadsheets.
  if (/^[\t\r]/.test(text)) return true
  const first = text.trimStart().charAt(0)
  return (FORMULA_PREFIXES as readonly string[]).includes(first)
}

export interface UploadRecord {
  upload_id: string
  dataset: UploadDataset
  period_start: string
  period_end: string
  /** The council system that the figures come from. */
  source_system: string
  /** The regulator or return that the council also reports this to. */
  reported_to: string
  uploaded_by_role: string
  uploaded_at: string
  version: number
  status: 'in_quarantine' | 'accepted' | 'rejected' | 'replaced'
  row_count: number
}
export * from './upload'
export * from './rate'

/**
 * The TruCycle figure that a comparison of council data shows (contract 1.3).
 * - `listed`, `handed_over`, `flytipping_reports`: the figure of the listing
 *   week of the snapshot (C1, C3 + C8, the fly-tipping reports of the week).
 * - `..._4_weeks`: the sum of that figure over the four listing weeks that end
 *   with the week of the snapshot (the weeks of `flows.frequency` and of
 *   `flytipping.trend`).
 */
export const COMPARISON_FIGURES = [
  'listed',
  'handed_over',
  'flytipping_reports',
  'listed_4_weeks',
  'handed_over_4_weeks',
  'flytipping_reports_4_weeks',
] as const
export type ComparisonFigure = (typeof COMPARISON_FIGURES)[number]

export interface CouncilData {
  uploads: UploadRecord[]
  /** Side by side. A TruCycle count and a council figure are never added. */
  comparisons: {
    label: string
    trucycle: Cell
    council: CouncilFigure | null
    /**
     * The TruCycle figure of `trucycle` (contract 1.3). Required when
     * `trucycle` is not `no_figure`, so that every audit links it to the
     * same figure in the other files.
     */
    figure?: ComparisonFigure
  }[]
}

export interface Exports {
  history: { exported_at: string; snapshot_id: string; file: string; by_role: string }[]
}

export interface Operations {
  builder_run: {
    started_at: string
    finished_at: string
    events_read: number
    events_rejected: number
    sum_rule_passed: boolean
  }
  isolation_tests: { id: string; passed: boolean }[]
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/** The name of the token claim that carries the council. */
export const COUNCIL_CLAIM = 'council_id'
export const ROLE_CLAIM = 'council_role'
export const ROLES = ['officer', 'staff'] as const
export type Role = (typeof ROLES)[number]
export * from './dictionary'
