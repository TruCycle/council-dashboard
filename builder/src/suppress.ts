/**
 * The suppression boundary of the builder. Every published cell of a snapshot
 * is decided here, and nowhere else. Contract 1.2 can replace this file.
 *
 * WHY A GUARD OF ITS OWN
 * The contract helpers (contract 1.1) are used, but they are not the only
 * guard: `protectTable` can pick a zero as a complement, does not protect
 * totals against the grand total, and `findRecoverableCells` sees one line at
 * a time only. So this file:
 * 1. Starts from `cellFromCount` and `protectTable` of the contract.
 * 2. Never uses a zero as a complement: a zero that `protectTable` hid is
 *    published as a zero again, and the loop picks a non-zero cell.
 * 3. Treats every total and every residual as a cell. A "line" says that its
 *    parts add up to its total, on raw counts. Lines cross files.
 * 4. Audits the result: for each hidden cell it looks for a second solution
 *    of all lines, in which that cell has another value (bound propagation
 *    and a bounded search). A hidden cell with a single possible value is a
 *    leak. The loop then hides one more cell, and audits again, to a fixed
 *    point. If no cell can be hidden, or the search hits its limit, it throws
 *    (fail closed: no snapshot).
 *
 * WHAT THE READER IS TAKEN TO KNOW (the model of contract 1.2, so that the
 * 1.2 helpers can replace this file with no change of behaviour)
 * - A value or zero cell is exact.
 * - A suppressed cell is 1 or more (a zero is never hidden).
 * - A partial total is `at_least` or more (and 1 or more).
 * - A count that is not captured, and a sum that is not published, are 0 or more.
 * - A line holds exactly: the sum of its parts is its total.
 * A hidden figure is recoverable when the lines leave it one possible value,
 * or when its largest possible value is below k (the reader learns that it is
 * a small count). A count that is not captured is recoverable when its
 * largest possible value is from 1 to k - 1 (a screen can work out a small
 * residual, for example C1 minus the captured outcomes).
 *
 * MAPPING TO CONTRACT 1.2 (for the later swap; K0 merges 1.2)
 * - `table()` is `protectTable(raw, { k, residual })`: the not-captured
 *   columns of the outcomes table are its residual (C4 + C5 for each row).
 * - `list()` is `protectList(raw, { k, fixedTotal: true })`: the total of
 *   every list here is published by another file.
 * - `audit()` is `auditLines(lines)` with `partIds` / `totalId` set to the
 *   figure ids of this plan; cross-file lines stay here.
 */
import {
  cell,
  cellFromCount,
  findRecoverableCells,
  protectTable,
  SUPPRESSION_K,
  type Cell,
  type Line,
  type ProtectedTable,
} from '@council/contracts'

export class SuppressionError extends Error {
  override name = 'SuppressionError'
}

export interface FigureOptions {
  /** A council count C1 to C8. The loop never changes it: it is cellFromCount only. */
  locked?: boolean
  /** Published as `not_captured`. */
  notCaptured?: boolean
  /** A sum that is not published (for example b2c + b2b). */
  virtual?: boolean
  /** A file that publishes the figure. A figure with no file is context only. */
  file?: string
  /** The first cell, when a table decided it. */
  cell?: Cell
}

interface Figure {
  id: string
  raw: number
  cell: Cell
  locked: boolean
  notCaptured: boolean
  virtual: boolean
  files: Set<string>
  order: number
  /** For a partial total: the line whose visible parts give `at_least`. */
  partialLine?: PlanLine
}

interface PlanLine {
  name: string
  parts: string[]
  total: string
}

export interface ProtectResult {
  cell(id: string): Cell
  /** The figures that the loop hid, in order. */
  extraHidden: string[]
}

export interface TableIds {
  cell(r: number, c: number): string
  row(r: number): string
  column(c: number): string
  grand: string
}

export interface TableOptions {
  file?: string
  /** Columns that are not captured: their cells are published as `not_captured`. */
  notCapturedColumns?: readonly number[]
}

const isExact = (c: Cell): boolean => c.state === 'value' || c.state === 'zero'
/** Search budget of one audit question. Past it, the answer is "leak". */
const NODE_LIMIT = 5_000
/** How far above its raw count an unbounded cell is tried in the search. */
const SEARCH_SPAN = 1_000

export class SuppressionPlan {
  readonly k: number
  private readonly figures = new Map<string, Figure>()
  private readonly lines: PlanLine[] = []
  private readonly extra: string[] = []

  constructor(k: number = SUPPRESSION_K) {
    if (!Number.isInteger(k) || k < SUPPRESSION_K) {
      throw new RangeError(`The threshold must be a whole number of ${SUPPRESSION_K} or more: ${k}`)
    }
    this.k = k
  }

  /** Adds a figure, or adds a file to a figure that is there already. */
  figure(id: string, raw: number, options: FigureOptions = {}): string {
    const known = this.figures.get(id)
    if (known) {
      if (known.raw !== raw) throw new RangeError(`Figure ${id} has two raw counts`)
      if (options.file) known.files.add(options.file)
      return id
    }
    const first =
      options.cell ??
      (options.notCaptured ? cell.notCaptured() : options.virtual ? cell.noFigure() : cellFromCount(raw, this.k))
    this.figures.set(id, {
      id,
      raw,
      cell: first,
      locked: options.locked ?? false,
      notCaptured: options.notCaptured ?? false,
      virtual: options.virtual ?? false,
      files: new Set(options.file ? [options.file] : []),
      order: this.figures.size,
    })
    return id
  }

  has(id: string): boolean {
    return this.figures.has(id)
  }

  /**
   * Adds a line: the parts add up to the total, on raw counts. A line that
   * does not hold is an error, or is skipped when it is optional (a line that
   * a reader could assume, which holds only for some data).
   */
  line(name: string, parts: readonly string[], total: string, options: { optional?: boolean } = {}): boolean {
    const sum = parts.reduce((a, id) => a + this.get(id).raw, 0)
    if (sum !== this.get(total).raw) {
      if (options.optional) return false
      throw new RangeError(`Line ${name} does not add up: ${parts.length} parts`)
    }
    this.lines.push({ name, parts: [...parts], total })
    return true
  }

  /**
   * A table of raw counts with its row totals, column totals and grand total.
   * The first cells come from `protectTable`; a zero that it hid is a zero
   * again. Rows, columns, and both lists of totals against the grand total
   * are lines.
   */
  table(name: string, raw: readonly (readonly number[])[], ids: TableIds, options: TableOptions = {}): ProtectedTable {
    const rows = raw.map((row) => [...row])
    const width = rows[0]?.length ?? 0
    const helper = rows.length > 0 && width > 0 ? protectTable(rows, this.k) : null
    const notCaptured = new Set(options.notCapturedColumns ?? [])
    const file = options.file
    rows.forEach((row, r) =>
      row.forEach((n, c) => {
        const first = helper?.cells[r]?.[c] ?? cellFromCount(n, this.k)
        this.figure(ids.cell(r, c), n, {
          file,
          notCaptured: notCaptured.has(c),
          // Never a zero as a complement.
          cell: notCaptured.has(c) ? cell.notCaptured() : n === 0 ? cell.zero() : first,
        })
      }),
    )
    const rowSums = rows.map((row) => row.reduce((a, b) => a + b, 0))
    const columnSums = Array.from({ length: width }, (_, c) => rows.reduce((a, row) => a + (row[c] ?? 0), 0))
    rowSums.forEach((n, r) => this.figure(ids.row(r), n, { file }))
    columnSums.forEach((n, c) => this.figure(ids.column(c), n, { file, notCaptured: notCaptured.has(c) }))
    this.figure(ids.grand, rowSums.reduce((a, b) => a + b, 0), { file })
    rows.forEach((row, r) => this.line(`${name} row ${r}`, row.map((_, c) => ids.cell(r, c)), ids.row(r)))
    for (let c = 0; c < width; c++) this.line(`${name} column ${c}`, rows.map((_, r) => ids.cell(r, c)), ids.column(c))
    this.line(`${name} row totals`, rows.map((_, r) => ids.row(r)), ids.grand)
    this.line(`${name} column totals`, columnSums.map((_, c) => ids.column(c)), ids.grand)
    return this.tableCells(rows.length, width, ids)
  }

  /**
   * A list of parts against a total figure that is there already (published
   * by another file). The first cells come from `protectTable` on one column
   * of the contract; a zero that it hid is a zero again.
   */
  list(name: string, ids: readonly string[], raw: readonly number[], totalId: string, options: { files?: readonly string[]; optional?: boolean } = {}): boolean {
    const first = raw.length > 0 ? protectTable(raw.map((n) => [n]), this.k).cells.map((row) => row[0]!) : []
    ids.forEach((id, i) => {
      const n = raw[i]!
      this.figure(id, n, { cell: n === 0 ? cell.zero() : first[i] })
      for (const file of options.files ?? []) this.figure(id, n, { file })
    })
    return this.line(name, ids, totalId, { optional: options.optional })
  }

  /** The current cells of a table that `table` added. */
  tableCells(height: number, width: number, ids: TableIds): ProtectedTable {
    return {
      cells: Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => this.get(ids.cell(r, c)).cell)),
      rowTotals: Array.from({ length: height }, (_, r) => this.get(ids.row(r)).cell),
      columnTotals: Array.from({ length: width }, (_, c) => this.get(ids.column(c)).cell),
      grandTotal: this.get(ids.grand).cell,
    }
  }

  /** For audits of cells that were made elsewhere. */
  setCell(id: string, value: Cell): void {
    this.get(id).cell = value
  }

  /** The current cell of a figure. */
  cellOf(id: string): Cell {
    return { ...this.get(id).cell }
  }

  /** The ids of the hidden figures that a reader can find, in figure order. */
  audit(): string[] {
    this.refreshPartials()
    const leaks = new Set<string>()
    for (const name of findRecoverableCells(this.contractLines())) {
      const line = this.lines.find((l) => l.name === name)
      const hidden = line?.parts.find((id) => this.get(id).cell.state === 'suppressed')
      if (hidden) leaks.add(hidden)
    }
    for (const id of new Solver(this).leaks()) leaks.add(id)
    return [...leaks].sort((a, b) => this.get(a).order - this.get(b).order)
  }

  /** Hides cells to a fixed point. Throws a SuppressionError when that is not possible. */
  protect(): ProtectResult {
    for (let round = 0; round <= this.figures.size; round++) {
      const leaks = this.audit()
      if (leaks.length === 0) {
        const cells = new Map([...this.figures.values()].map((f) => [f.id, f.cell]))
        return {
          cell: (id: string) => {
            const c = cells.get(id)
            if (!c) throw new RangeError(`No figure ${id}`)
            return { ...c }
          },
          extraHidden: [...this.extra],
        }
      }
      this.hideOneMore(leaks[0]!)
    }
    throw new SuppressionError('Suppression did not reach a fixed point')
  }

  // -------------------------------------------------------------------------

  get(id: string): Figure {
    const f = this.figures.get(id)
    if (!f) throw new RangeError(`No figure ${id}`)
    return f
  }

  allLines(): readonly PlanLine[] {
    return this.lines
  }

  allFigures(): Figure[] {
    return [...this.figures.values()]
  }

  /** The lines as the contract sees them: a sum that is not published has no figure. */
  private contractLines(): Line[] {
    return this.lines.map((l) => ({
      name: l.name,
      parts: l.parts.map((id) => this.get(id).cell),
      total: this.get(l.total).cell,
    }))
  }

  private refreshPartials(): void {
    for (const f of this.figures.values()) {
      if (f.cell.state !== 'partial_total' || !f.partialLine) continue
      const atLeast = f.partialLine.parts.reduce((a, id) => {
        const c = this.get(id).cell
        return a + (c.state === 'value' ? c.value : 0)
      }, 0)
      f.cell = cell.partialTotal(atLeast)
    }
  }

  /** Hides one more figure, so that `leak` gets a second possible value. */
  private hideOneMore(leak: string): void {
    const near = this.lines.filter((l) => l.total === leak || l.parts.includes(leak))
    if (this.tryHide(near, leak)) return
    // The leak comes from lines further away: look in its whole component.
    const component = this.componentLines(leak)
    if (this.tryHide(component, leak)) return
    throw new SuppressionError(`A hidden cell cannot be protected (${leak}): no other cell can be hidden`)
  }

  private canHide(id: string, leak: string, forced: ReadonlySet<string>): boolean {
    const f = this.get(id)
    // A value cell is never a zero (zero has its own state), so no zero is a complement.
    return id !== leak && !f.locked && !f.virtual && f.cell.state === 'value' && !forced.has(id)
  }

  /**
   * The figures that the reader would still know if every other hideable
   * figure were hidden: locked counts, zeros, counts that the method makes 0,
   * and (to a fixed point) a known figure whose line has every other member
   * in this set. Hiding one of them is no use.
   */
  private forcedKnown(): Set<string> {
    const forced = new Set<string>()
    for (const f of this.figures.values()) {
      if ((f.locked && isExact(f.cell)) || f.cell.state === 'zero' || (f.cell.state === 'not_captured' && f.raw === 0)) forced.add(f.id)
    }
    for (let changed = true; changed; ) {
      changed = false
      for (const l of this.lines) {
        const open = [...l.parts, l.total].filter((m) => !forced.has(m))
        const last = open[0]
        if (open.length === 1 && last !== undefined && isExact(this.get(last).cell)) {
          forced.add(last)
          changed = true
        }
      }
    }
    return forced
  }

  /** 1 when a line of the figure has every other member known now: hide it after the others. */
  private softPin(id: string): number {
    const known = (f: Figure) => isExact(f.cell) || (f.cell.state === 'not_captured' && f.raw === 0)
    return this.lines.some(
      (l) => (l.total === id || l.parts.includes(id)) && [...l.parts, l.total].filter((m) => m !== id).every((m) => known(this.get(m))),
    )
      ? 1
      : 0
  }

  private tryHide(lines: readonly PlanLine[], leak: string): boolean {
    const forced = this.forcedKnown()
    const best = (ids: string[]): Figure | undefined =>
      ids
        .map((id) => ({ f: this.get(id), soft: this.softPin(id) }))
        .sort((a, b) => a.soft - b.soft || a.f.raw - b.f.raw || a.f.order - b.f.order)[0]?.f
    const part = best([...new Set(lines.flatMap((l) => l.parts))].filter((id) => this.canHide(id, leak, forced)))
    if (part) {
      part.cell = cell.suppressed()
      this.extra.push(part.id)
      return true
    }
    const total = best([...new Set(lines.map((l) => l.total))].filter((id) => this.canHide(id, leak, forced)))
    if (!total) return false
    // A closing figure that one file shows only can be a partial total.
    const line = lines.find((l) => l.total === total.id)
    if (total.files.size <= 1 && line) {
      total.partialLine = line
      total.cell = cell.partialTotal(0)
    } else {
      total.cell = cell.suppressed()
    }
    this.extra.push(total.id)
    return true
  }

  private componentLines(start: string): PlanLine[] {
    const seen = new Set<string>([start])
    const out: PlanLine[] = []
    const queue = [start]
    while (queue.length > 0) {
      const id = queue.shift()!
      for (const l of this.lines) {
        if (out.includes(l) || !(l.total === id || l.parts.includes(id))) continue
        out.push(l)
        for (const m of [...l.parts, l.total]) {
          if (!seen.has(m) && !isExact(this.get(m).cell)) {
            seen.add(m)
            queue.push(m)
          }
        }
      }
    }
    return out
  }
}

// ---------------------------------------------------------------------------
// The audit: can a hidden figure take a second value?
// ---------------------------------------------------------------------------

interface Equation {
  vars: number[]
  coefs: number[]
  constant: number
}

class SearchLimit extends Error {}

class Solver {
  private readonly vars: Figure[] = []
  private readonly index = new Map<string, number>()
  private readonly lo: number[] = []
  private readonly hi: number[] = []
  private readonly raw: number[] = []
  private readonly check: ('hidden' | 'residual' | null)[] = []
  private readonly k: number
  private readonly equations: Equation[] = []
  /** For each variable: its component (variables joined by equations). */
  private readonly compOf: number[] = []
  private compVars: number[][] = []
  private compEqs: Equation[][] = []
  private active: { vars: number[]; eqs: Equation[] } = { vars: [], eqs: [] }
  private nodes = 0

  constructor(private readonly plan: SuppressionPlan) {
    const k = plan.k
    this.k = k
    for (const f of plan.allFigures()) {
      const domain = this.domain(f)
      if (domain === null) continue
      this.index.set(f.id, this.vars.length)
      this.vars.push(f)
      this.lo.push(domain.lo)
      this.hi.push(domain.hi)
      this.raw.push(f.raw)
      this.check.push(domain.check)
    }
    for (const l of plan.allLines()) {
      const eq: Equation = { vars: [], coefs: [], constant: 0 }
      const add = (id: string, sign: number) => {
        const i = this.index.get(id)
        if (i === undefined) eq.constant -= sign * this.constantOf(plan.get(id))
        else {
          eq.vars.push(i)
          eq.coefs.push(sign)
        }
      }
      l.parts.forEach((id) => add(id, 1))
      add(l.total, -1)
      if (eq.vars.length > 0) this.equations.push(eq)
    }
    // Components: a search only looks at the variables and lines of one.
    const parent = this.vars.map((_, i) => i)
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
    for (const eq of this.equations) for (const v of eq.vars) parent[find(v)] = find(eq.vars[0]!)
    const ids = new Map<number, number>()
    this.vars.forEach((_, i) => {
      const root = find(i)
      if (!ids.has(root)) {
        ids.set(root, this.compVars.length)
        this.compVars.push([])
        this.compEqs.push([])
      }
      const c = ids.get(root)!
      this.compOf[i] = c
      this.compVars[c]!.push(i)
    })
    for (const eq of this.equations) this.compEqs[this.compOf[eq.vars[0]!]!]!.push(eq)
  }

  /** Null for a figure that the reader knows exactly. */
  private domain(f: Figure): { lo: number; hi: number; check: 'hidden' | 'residual' | null } | null {
    const c = f.cell
    switch (c.state) {
      case 'value':
      case 'zero':
        return null
      case 'suppressed':
        return { lo: 1, hi: Infinity, check: 'hidden' }
      case 'partial_total':
        return { lo: Math.max(1, Math.min(c.at_least, f.raw)), hi: Infinity, check: 'hidden' }
      case 'not_captured':
        return { lo: 0, hi: Infinity, check: 'residual' }
      case 'no_figure':
        return { lo: 0, hi: Infinity, check: null }
    }
  }

  private constantOf(f: Figure): number {
    return f.cell.state === 'value' ? f.cell.value : f.raw
  }

  /** True when a solution shows that hidden figure `i` is safe. */
  private safeIn(i: number, solution: readonly number[]): boolean {
    const v = solution[i]!
    if (this.check[i] === 'residual') return v >= this.k
    // A hidden figure needs a second value, and a value of k or more.
    return this.raw[i]! >= this.k ? v !== this.raw[i] : v >= this.k
  }

  /** The hidden figures that a reader can find (pinned or below k). */
  leaks(): string[] {
    const proven = new Set<number>()
    const out: string[] = []
    for (let x = 0; x < this.vars.length; x++) {
      const check = this.check[x]
      if (check === null || proven.has(x)) continue
      const witness = this.findSafe(x)
      if (witness === null) {
        // A residual is a leak only when it can be from 1 to k - 1.
        if (check === 'residual' && this.raw[x] === 0 && this.solveWith(x, 1, this.k - 1) === null) continue
        out.push(this.vars[x]!.id)
        continue
      }
      for (const i of this.compVars[this.compOf[x]!]!) if (this.check[i] !== null && this.safeIn(i, witness)) proven.add(i)
    }
    return out
  }

  /** A solution of every line that shows `x` is safe, or null. */
  private findSafe(x: number): number[] | null {
    const rawX = this.raw[x]!
    if (this.check[x] === 'residual' || rawX < this.k) return this.solveWith(x, this.k, Infinity)
    return this.solveWith(x, rawX + 1, Infinity) ?? this.solveWith(x, 0, rawX - 1)
  }

  /** A solution of every line with `x` in [lo, hi], or null. */
  private solveWith(x: number, lo: number, hi: number): number[] | null {
    const l = [...this.lo]
    const h = [...this.hi]
    l[x] = Math.max(l[x]!, lo)
    h[x] = Math.min(h[x]!, hi)
    if (l[x]! > h[x]!) return null
    const c = this.compOf[x]!
    this.active = { vars: this.compVars[c]!, eqs: this.compEqs[c]! }
    this.nodes = 0
    try {
      return this.search(l, h)
    } catch (error) {
      // Past the budget the answer is "no such solution": fail closed.
      if (!(error instanceof SearchLimit)) throw error
      return null
    }
  }

  private search(lo: number[], hi: number[]): number[] | null {
    if (++this.nodes > NODE_LIMIT) throw new SearchLimit()
    if (!this.propagate(lo, hi)) return null
    let pick = -1
    for (const i of this.active.vars) {
      if (lo[i] === hi[i]) continue
      if (pick === -1 || hi[i]! - lo[i]! < hi[pick]! - lo[pick]!) pick = i
    }
    if (pick === -1) return lo
    const start = Math.min(Math.max(this.raw[pick]!, lo[pick]!), hi[pick]!)
    const top = Math.min(hi[pick]!, this.raw[pick]! + SEARCH_SPAN)
    for (let step = 0; start + step <= top || start - step >= lo[pick]!; step++) {
      for (const v of step === 0 ? [start] : [start + step, start - step]) {
        if (v < lo[pick]! || v > top) continue
        const l = [...lo]
        const h = [...hi]
        l[pick] = v
        h[pick] = v
        const found = this.search(l, h)
        if (found) return found
      }
    }
    return null
  }

  /** Tightens the bounds with every equation. False when a bound crosses. */
  private propagate(lo: number[], hi: number[]): boolean {
    for (let pass = 0; pass < 200; pass++) {
      let changed = false
      for (const eq of this.active.eqs) {
        // sum coef * var = constant
        const minOf = (j: number) => (eq.coefs[j]! > 0 ? lo[eq.vars[j]!]! : -hi[eq.vars[j]!]!)
        const maxOf = (j: number) => (eq.coefs[j]! > 0 ? hi[eq.vars[j]!]! : -lo[eq.vars[j]!]!)
        let minSum = 0
        let maxSum = 0
        let minInf = 0
        let maxInf = 0
        for (let j = 0; j < eq.vars.length; j++) {
          const a = minOf(j)
          const b = maxOf(j)
          if (a === -Infinity) minInf += 1
          else minSum += a
          if (b === Infinity) maxInf += 1
          else maxSum += b
        }
        for (let j = 0; j < eq.vars.length; j++) {
          const a = minOf(j)
          const b = maxOf(j)
          const othersMin = minInf - (a === -Infinity ? 1 : 0) > 0 ? -Infinity : minSum - (a === -Infinity ? 0 : a)
          const othersMax = maxInf - (b === Infinity ? 1 : 0) > 0 ? Infinity : maxSum - (b === Infinity ? 0 : b)
          // coef * var is in [constant - othersMax, constant - othersMin].
          const low = eq.constant - othersMax
          const high = eq.constant - othersMin
          const i = eq.vars[j]!
          const [newLo, newHi] = eq.coefs[j]! > 0 ? [Math.ceil(low), Math.floor(high)] : [Math.ceil(-high), Math.floor(-low)]
          if (newLo > lo[i]!) {
            lo[i] = newLo
            changed = true
          }
          if (newHi < hi[i]!) {
            hi[i] = newHi
            changed = true
          }
          if (lo[i]! > hi[i]!) return false
        }
      }
      if (!changed) return true
    }
    return true
  }
}

// ---------------------------------------------------------------------------
// Tables on their own (for tests, and for any one-table use)
// ---------------------------------------------------------------------------

const tableIds = (name: string): TableIds => ({
  cell: (r, c) => `${name}:${r}:${c}`,
  row: (r) => `${name}:row:${r}`,
  column: (c) => `${name}:column:${c}`,
  grand: `${name}:grand`,
})

/** `protectTable` with this file's guard: no zero complement, totals protected, audited. */
export function protectTableAudited(raw: readonly (readonly number[])[], k: number = SUPPRESSION_K): ProtectedTable {
  const plan = new SuppressionPlan(k)
  const ids = tableIds('t')
  plan.table('t', raw, ids)
  plan.protect()
  return plan.tableCells(raw.length, raw[0]?.length ?? 0, ids)
}

/** The ids of the hidden cells of a published table that a reader can find. */
export function auditTable(raw: readonly (readonly number[])[], published: ProtectedTable, k: number = SUPPRESSION_K): string[] {
  const plan = new SuppressionPlan(k)
  const ids = tableIds('t')
  plan.table('t', raw, ids)
  raw.forEach((row, r) => row.forEach((_, c) => plan.setCell(ids.cell(r, c), published.cells[r]![c]!)))
  published.rowTotals.forEach((c, r) => plan.setCell(ids.row(r), c))
  published.columnTotals.forEach((c, i) => plan.setCell(ids.column(i), c))
  plan.setCell(ids.grand, published.grandTotal)
  return plan.audit()
}
