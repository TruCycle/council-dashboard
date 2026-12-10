/**
 * The suppression boundary of the builder. Every published cell of a snapshot
 * is decided here, and nowhere else. It is built on contract 1.2 and has no
 * suppression rule or audit of its own.
 *
 * HOW
 * 1. A figure is one count with one id. A figure that two files publish has
 *    one id and one cell, so a reader who joins the files is in the audit.
 * 2. A line says that its parts add up to its total, on raw counts. Lines
 *    cross files (for example the wards of a measure against a count of the
 *    overview).
 * 3. First cells: `cellFromCount` for each count; `protectTable(raw, { k,
 *    residual })` for a table (the not-captured columns are the residual of
 *    each row); `protectList(raw, { k, fixedTotal })` for a list (fixedTotal
 *    when its total is a council count, which is always published as
 *    `cellFromCount`).
 * 4. The cross-file loop: `auditLines` of the contract on every line, with
 *    `partIds` and `totalId` set to the figure ids. While it finds a
 *    recoverable figure, one more figure is hidden (the rule of contract
 *    1.2: the smallest non-zero open figure of a line that gives the figure
 *    away on its own, else of its lines, else of any line with an unknown).
 *    A complement that locked or known figures fix exactly, whatever else
 *    is hidden (for example the handed-over figure of an earlier week,
 *    which is C3 + C8 of locked counts), is no secret: it is shown again
 *    and never hidden. Then each
 *    extra figure that is not needed is shown again, largest first.
 * 5. The result is checked once more with `assertNoRecoverableCells`.
 * 6. Fail closed: when no figure is left to hide, a `SuppressionError` is
 *    thrown and no snapshot is made.
 *
 * WHAT OTHER SNAPSHOTS ADD (the history and revision rules, see build.ts)
 * - A fixed figure has a cell that another snapshot published. Its cell is
 *   never changed here: it is not hidden, not shown again, and it has no raw
 *   count, so it is in no raw line.
 * - Context lines are the lines of other snapshots, with their published
 *   cells and shared figure ids. They are in every audit of the plan.
 * - A forced figure is hidden because an earlier revision of the week hid
 *   it. It is never shown again (a zero cannot be forced: it is refused).
 * - A prior is the cell that an earlier revision published for a figure.
 *   While the figure is hidden here, the audit knows the prior: a figure that
 *   the reader saw before is not protected by hiding it now.
 *
 * Cells are made as in the contract: a hidden total with raw k or more is
 * `partial_total` only when the parts that are shown add up to k or more;
 * else it is `suppressed`. A zero is never hidden. A council count (C1 to C8)
 * is locked: it is `cellFromCount` only, and is never hidden to protect
 * another figure.
 */
import {
  assertNoRecoverableCells,
  auditLines,
  cell,
  cellFromCount,
  protectList,
  protectTable,
  SUPPRESSION_K,
  SuppressionError,
  tableLines,
  type Cell,
  type Line,
  type LineRelation,
  type ProtectedTable,
  type RecoverableCell,
} from '@council/contracts'

export { SuppressionError }

export interface FigureOptions {
  /** A council count C1 to C8. The loop never hides it: it is cellFromCount only. */
  locked?: boolean
  /** Published as `not_captured`. */
  notCaptured?: boolean
  /** A sum that is not published (for example b2c + b2b): `no_figure` to the reader. */
  virtual?: boolean
  /** A file that publishes the figure. A figure with no file is context only. */
  file?: string
}

const isHidden = (c: Cell): boolean => c.state === 'suppressed' || c.state === 'partial_total'

/**
 * The cell of a hidden total whose shown parts add up to `atLeast`: "22+"
 * (partial_total) only when that is k or more, else suppressed. (In a plan
 * a shown part is 0 or k or more, so the rule matters only as a guard; it is
 * a function of its own so that a test holds it, review 4 SF-4.)
 */
export function hiddenTotalCell(atLeast: number, k: number): Cell {
  return atLeast >= k ? cell.partialTotal(atLeast) : cell.suppressed()
}

interface Figure {
  id: string
  raw: number
  locked: boolean
  notCaptured: boolean
  virtual: boolean
  /** Hidden by rule 1, by a contract helper, or by the loop. */
  hidden: boolean
  /** Hidden by the first cells of a contract helper (not by rule 1). */
  byHelper: boolean
  /** Hidden by the cross-file loop. */
  byLoop: boolean
  /** The reader knows it exactly from other figures: hiding it is no use, so it is never hidden. */
  known: boolean
  /** The cell that another snapshot published. No raw count; never changed here. */
  fixed: Cell | null
  /** Hidden because an earlier revision hid it. Never shown again. */
  forced: boolean
  /** The cells that earlier revisions published for this figure. */
  priors: Cell[]
  files: Set<string>
  order: number
}

interface PlanLine {
  name: string
  parts: string[]
  total: string
  /** 'eq': the parts add up to the total. 'le': to the total or less (contract 1.3). */
  relation: LineRelation
}

export interface ProtectResult {
  cell(id: string): Cell
  /** The figures that the cross-file loop hid beyond rule 1 and the contract helpers, in figure order. */
  extraHidden: string[]
  /** The figures that the contract helpers hid beyond rule 1, and that stay hidden. */
  helperHidden: string[]
  /** The figures that stay hidden because an earlier revision hid them. */
  forcedHidden: string[]
}

export interface TableIds {
  cell(r: number, c: number): string
  row(r: number): string
  column(c: number): string
  grand: string
}

export interface TableOptions {
  file?: string
  /** Columns that are not captured: published as `not_captured`, and the residual of each row. */
  notCapturedColumns?: readonly number[]
}

export class SuppressionPlan {
  readonly k: number
  private readonly figures = new Map<string, Figure>()
  private readonly lines: PlanLine[] = []
  private readonly contextLines: Line[] = []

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
      if (known.fixed) throw new RangeError(`Figure ${id} is fixed: it has no raw count`)
      if (known.raw !== raw) throw new RangeError(`Figure ${id} has two raw counts`)
      if (options.file) known.files.add(options.file)
      return id
    }
    const first = cellFromCount(raw, this.k)
    const notCaptured = options.notCaptured ?? false
    const virtual = options.virtual ?? false
    this.figures.set(id, {
      id,
      raw,
      locked: options.locked ?? false,
      notCaptured,
      virtual,
      hidden: !notCaptured && !virtual && first.state === 'suppressed',
      byHelper: false,
      byLoop: false,
      known: false,
      fixed: null,
      forced: false,
      priors: [],
      files: new Set(options.file ? [options.file] : []),
      order: this.figures.size,
    })
    return id
  }

  /**
   * Adds a figure whose cell another snapshot published (for example a figure
   * of an earlier week). The cell is published as it is.
   */
  fixed(id: string, published: Cell, options: { file?: string } = {}): string {
    const known = this.figures.get(id)
    if (known) {
      if (!known.fixed || JSON.stringify(known.fixed) !== JSON.stringify(published)) throw new RangeError(`Figure ${id} has two cells`)
      if (options.file) known.files.add(options.file)
      return id
    }
    this.figures.set(id, {
      id,
      raw: Number.NaN,
      locked: true,
      notCaptured: false,
      virtual: false,
      hidden: isHidden(published),
      byHelper: false,
      byLoop: false,
      known: false,
      fixed: { ...published },
      forced: false,
      priors: [],
      files: new Set(options.file ? [options.file] : []),
      order: this.figures.size,
    })
    return id
  }

  /** Adds lines of other snapshots (published cells, shared ids) to every audit. */
  context(lines: readonly Line[]): void {
    for (const l of lines) {
      this.contextLines.push({ ...l, parts: l.parts.map((c) => ({ ...c })), total: { ...l.total }, partIds: [...(l.partIds ?? [])] })
    }
  }

  /** Hides a figure for good: an earlier revision hid it. */
  forceHide(id: string): void {
    const f = this.get(id)
    if (f.fixed || f.notCaptured || f.virtual) throw new RangeError(`Figure ${id} cannot be forced`)
    if (f.raw === 0) throw new SuppressionError(`Figure ${id} is zero: a zero is never hidden`)
    f.hidden = true
    f.forced = true
    f.byHelper = false
    f.byLoop = false
    f.known = false
  }

  /** Records the cell that an earlier revision published for a figure. */
  prior(id: string, published: Cell): void {
    const f = this.get(id)
    if (f.fixed) throw new RangeError(`Figure ${id} is fixed`)
    f.priors.push({ ...published })
  }

  has(id: string): boolean {
    return this.figures.has(id)
  }

  /**
   * Adds a line: the parts add up to the total, on raw counts. With relation
   * 'le', the parts add up to the total or less: a subset that a reader knows
   * from the published meanings (for example handed over <= listed in a
   * ward). A line that does not hold is an error, or is skipped when it is
   * optional (a line that a reader could assume, which holds only for some
   * data).
   */
  line(name: string, parts: readonly string[], total: string, options: { optional?: boolean; relation?: LineRelation } = {}): boolean {
    for (const id of [...parts, total]) if (this.get(id).fixed) throw new RangeError(`Line ${name}: figure ${id} is fixed and has no raw count`)
    const relation = options.relation ?? 'eq'
    const sum = parts.reduce((a, id) => a + this.get(id).raw, 0)
    const holds = relation === 'le' ? sum <= this.get(total).raw : sum === this.get(total).raw
    if (!holds) {
      if (options.optional) return false
      throw new RangeError(`Line ${name} does not hold: ${parts.length} parts`)
    }
    this.lines.push({ name, parts: [...parts], total, relation })
    return true
  }

  /**
   * A table of raw counts with its row totals, column totals and grand total.
   * The first cells come from `protectTable(raw, { k, residual })`: the
   * captured columns are the cells, the not-captured columns are the
   * residual of each row. A figure that is there already (a council count)
   * keeps its cell. Rows, columns, and both lists of totals are lines.
   */
  table(name: string, raw: readonly (readonly number[])[], ids: TableIds, options: TableOptions = {}): void {
    const rows = raw.map((row) => [...row])
    const width = rows[0]?.length ?? 0
    if (rows.some((row) => row.length !== width)) throw new RangeError(`Table ${name}: rows have different lengths`)
    const notCaptured = new Set(options.notCapturedColumns ?? [])
    const shownColumns = Array.from({ length: width }, (_, c) => c).filter((c) => !notCaptured.has(c))
    const file = options.file
    const rowSums = rows.map((row) => row.reduce((a, b) => a + b, 0))
    const columnSums = Array.from({ length: width }, (_, c) => rows.reduce((a, row) => a + row[c]!, 0))
    const grand = rowSums.reduce((a, b) => a + b, 0)

    // Which figures are new: only they take a first cell from the helper.
    const fresh = new Set<string>()
    const add = (id: string, n: number, opts: FigureOptions) => {
      if (!this.has(id)) fresh.add(id)
      this.figure(id, n, { file, ...opts })
    }
    rows.forEach((row, r) => row.forEach((n, c) => add(ids.cell(r, c), n, { notCaptured: notCaptured.has(c) })))
    rowSums.forEach((n, r) => add(ids.row(r), n, {}))
    columnSums.forEach((n, c) => add(ids.column(c), n, { notCaptured: notCaptured.has(c) }))
    add(ids.grand, grand, {})

    if (rows.length > 0 && shownColumns.length > 0) {
      const helper = protectTable(
        rows.map((row) => shownColumns.map((c) => row[c]!)),
        notCaptured.size > 0
          ? { k: this.k, residual: rows.map((row) => [...notCaptured].reduce((a, c) => a + row[c]!, 0)) }
          : { k: this.k },
      )
      const take = (id: string, c: Cell) => {
        if (fresh.has(id)) this.fromHelper(id, c)
      }
      rows.forEach((_, r) => shownColumns.forEach((c, j) => take(ids.cell(r, c), helper.cells[r]![j]!)))
      rows.forEach((_, r) => take(ids.row(r), helper.rowTotals[r]!))
      shownColumns.forEach((c, j) => take(ids.column(c), helper.columnTotals[j]!))
      take(ids.grand, helper.grandTotal)
    }

    rows.forEach((row, r) => this.line(`${name} row ${r}`, row.map((_, c) => ids.cell(r, c)), ids.row(r)))
    for (let c = 0; c < width; c++) this.line(`${name} column ${c}`, rows.map((_, r) => ids.cell(r, c)), ids.column(c))
    this.line(`${name} row totals`, rows.map((_, r) => ids.row(r)), ids.grand)
    this.line(`${name} column totals`, columnSums.map((_, c) => ids.column(c)), ids.grand)
  }

  /**
   * A list of parts against a total figure that is there already. The first
   * cells of the parts come from `protectList`, with `fixedTotal` when the
   * total is a locked council count. A list whose line does not hold for
   * this data (optional) is published, but it is no line.
   */
  list(
    name: string,
    ids: readonly string[],
    raw: readonly number[],
    totalId: string,
    options: { files?: readonly string[]; optional?: boolean } = {},
  ): boolean {
    const files = options.files ?? []
    const fresh = ids.filter((id) => !this.has(id))
    ids.forEach((id, i) => {
      this.figure(id, raw[i]!)
      for (const file of files) this.figure(id, raw[i]!, { file })
    })
    const holds = this.line(name, ids, totalId, { optional: options.optional })
    if (raw.length > 0) {
      const total = this.get(totalId)
      const helper = protectList(raw, { k: this.k, fixedTotal: holds && total.locked })
      ids.forEach((id, i) => {
        if (fresh.includes(id)) this.fromHelper(id, helper.parts[i]!)
      })
    }
    return holds
  }

  /** The current cell of a figure. */
  cellOf(id: string): Cell {
    return this.cellNow(this.get(id))
  }

  /**
   * The lines as the contract sees them, with the figure ids: the lines of
   * the plan, the context lines, one line for each fixed figure (so that every
   * fixed figure is in the audit under its id), and one line for each prior of
   * a figure that is hidden now (the reader knows that cell).
   */
  contractLines(): Line[] {
    const own: Line[] = this.lines.map((l) => ({
      name: l.name,
      parts: l.parts.map((id) => this.cellOf(id)),
      partIds: [...l.parts],
      total: this.cellOf(l.total),
      totalId: l.total,
      relation: l.relation,
    }))
    const same = (name: string, id: string, a: Cell, b: Cell): Line => ({ name, parts: [a], partIds: [id], total: b, totalId: id })
    const extra: Line[] = []
    for (const f of this.figures.values()) {
      if (f.fixed) extra.push(same(`published before: ${f.id}`, f.id, f.fixed, f.fixed))
      else if (f.hidden) for (const p of f.priors) extra.push(same(`earlier revision: ${f.id}`, f.id, this.cellNow(f), p))
    }
    return [...own, ...this.contextLines.map((l) => ({ ...l })), ...extra]
  }

  /** The lines of the plan (not the context lines), with their figure ids. */
  ownLines(): { name: string; parts: string[]; total: string; relation: LineRelation }[] {
    return this.lines.map((l) => ({ name: l.name, parts: [...l.parts], total: l.total, relation: l.relation }))
  }

  /** What the contract audit finds in the current cells. */
  audit(): RecoverableCell[] {
    return auditLines(this.contractLines(), this.k)
  }

  /** Hides figures to a fixed point. Throws a SuppressionError when that is not possible. */
  protect(): ProtectResult {
    const figures = [...this.figures.values()]
    // Each figure is hidden by the loop once, or shown as known once: 2n rounds at most.
    for (let round = 0; round <= 2 * figures.length; round++) {
      const findings = this.audit()
      if (findings.length === 0) {
        this.cleanUp()
        assertNoRecoverableCells(this.contractLines(), this.k)
        const cells = new Map(figures.map((f) => [f.id, this.cellNow(f)]))
        return {
          cell: (id: string) => {
            const c = cells.get(id)
            if (!c) throw new RangeError(`No figure ${id}`)
            return { ...c }
          },
          extraHidden: figures.filter((f) => f.hidden && f.byLoop).map((f) => f.id),
          helperHidden: figures.filter((f) => f.hidden && f.byHelper).map((f) => f.id),
          forcedHidden: figures.filter((f) => f.forced).map((f) => f.id),
        }
      }
      const bad = findings.find((f) => f.reason === 'inconsistent')
      if (bad) throw new SuppressionError(`The raw counts disagree with their lines (${bad.lines.join(', ')})`, findings)
      // A complement (not a count below k) that the other figures fix
      // exactly is no secret: show it again. Its value is k or more.
      const known = findings.filter((f) => {
        const fig = this.figures.get(f.id)
        return (
          f.reason === 'pinned' &&
          fig !== undefined &&
          fig.hidden &&
          (fig.byHelper || fig.byLoop) &&
          fig.raw >= this.k &&
          this.pinnedWhateverIsHidden(fig)
        )
      })
      if (known.length > 0) {
        for (const f of known) {
          const fig = this.get(f.id)
          fig.hidden = false
          fig.byHelper = false
          fig.byLoop = false
          fig.known = true
        }
        continue
      }
      const pick = this.pick(findings)
      if (!pick) {
        throw new SuppressionError(
          `No figure is left to hide, and a hidden figure can be recovered (${findings[0]!.id}: ${findings[0]!.lines.join(', ')})`,
          findings,
        )
      }
      pick.hidden = true
      pick.byLoop = true
    }
    throw new SuppressionError('Suppression did not reach a fixed point')
  }

  // -------------------------------------------------------------------------

  get(id: string): Figure {
    const f = this.figures.get(id)
    if (!f) throw new RangeError(`No figure ${id}`)
    return f
  }

  /** Takes the first cell that a contract helper gave to a new figure. */
  private fromHelper(id: string, c: Cell): void {
    const f = this.get(id)
    if (f.fixed || f.forced || f.notCaptured || f.virtual || f.locked || f.known || f.raw === 0) return
    if ((c.state === 'suppressed' || c.state === 'partial_total') && !f.hidden) {
      f.hidden = true
      f.byHelper = true
    }
  }

  /** The cell of a figure, by the rules of the contract. */
  private cellNow(f: Figure): Cell {
    if (f.fixed) return { ...f.fixed }
    if (f.notCaptured) return cell.notCaptured()
    if (f.virtual) return cell.noFigure()
    if (!f.hidden) return cellFromCount(f.raw, this.k)
    if (f.raw >= this.k) {
      // "22+": the parts that are shown. Only when that figure is k or more.
      let atLeast = 0
      for (const l of this.lines) {
        // Only an equality says what the shown parts of a total are.
        if (l.total !== f.id || l.relation !== 'eq') continue
        const shown = l.parts.reduce((a, id) => {
          const p = this.get(id)
          return a + (p.hidden || p.notCaptured || p.virtual || p.fixed ? 0 : p.raw)
        }, 0)
        atLeast = Math.max(atLeast, shown)
      }
      return hiddenTotalCell(atLeast, this.k)
    }
    return cell.suppressed()
  }

  /** True when the figure stays pinned even if every other open figure is hidden: only locked or known figures fix it. */
  private pinnedWhateverIsHidden(target: Figure): boolean {
    const extra = [...this.figures.values()].filter((f) => f !== target && this.open(f))
    for (const f of extra) f.hidden = true
    try {
      return this.audit().some((x) => x.id === target.id && x.reason === 'pinned')
    } finally {
      for (const f of extra) f.hidden = false
    }
  }

  private open(f: Figure): boolean {
    return !f.hidden && !f.known && !f.locked && !f.forced && !f.fixed && !f.notCaptured && !f.virtual && f.raw > 0
  }

  private isTotal(f: Figure): boolean {
    return this.lines.some((l) => l.total === f.id && l.relation === 'eq')
  }

  /** The rule of contract 1.2 for the next figure to hide, on the figure ids of the plan. */
  private pick(findings: readonly RecoverableCell[]): Figure | undefined {
    const members = (l: PlanLine) => [...l.parts, l.total]
    const unknown = (id: string) => {
      const f = this.get(id)
      return f.hidden || f.notCaptured || f.virtual
    }
    const linesOf = (id: string) => this.lines.filter((l) => members(l).includes(id))
    const singleOf = (id: string) => linesOf(id).filter((l) => members(l).filter(unknown).length === 1)
    const targets = findings.map((f) => f.id).filter((id) => this.figures.has(id))
    const target = targets.find((id) => singleOf(id).length > 0) ?? targets[0]
    if (target === undefined) return undefined
    const better = (a: Figure, b: Figure) => {
      if (a.raw !== b.raw) return a.raw < b.raw
      const ta = this.isTotal(a)
      const tb = this.isTotal(b)
      if (ta !== tb) return !ta
      return a.order < b.order
    }
    const groups = [singleOf(target), linesOf(target), this.lines.filter((l) => members(l).some(unknown))]
    for (const group of groups) {
      let best: Figure | undefined
      for (const id of new Set(group.flatMap(members))) {
        const f = this.get(id)
        if (id === target || !this.open(f)) continue
        if (!best || better(f, best)) best = f
      }
      if (best) return best
    }
    return undefined
  }

  /** Shows again each figure that a helper or the loop hid and that is not needed, largest first. */
  private cleanUp(): void {
    const extra = [...this.figures.values()]
      .filter((f) => f.hidden && (f.byHelper || f.byLoop))
      .sort((a, b) => b.raw - a.raw || b.order - a.order)
    for (const f of extra) {
      f.hidden = false
      if (this.audit().length > 0) f.hidden = true
      else {
        f.byHelper = false
        f.byLoop = false
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Tables on their own (for tests, and for any one-table use)
// ---------------------------------------------------------------------------

const tableIds = (name: string): TableIds => ({
  cell: (r, c) => `${name}:${r}.${c}`,
  row: (r) => `${name}:row ${r}`,
  column: (c) => `${name}:column ${c}`,
  grand: `${name}:grand`,
})

/** One table through the boundary: the first cells of `protectTable`, the loop and the final audit. */
export function protectTableAudited(raw: readonly (readonly number[])[], k: number = SUPPRESSION_K): ProtectedTable {
  const plan = new SuppressionPlan(k)
  const ids = tableIds('table')
  plan.table('table', raw, ids)
  const result = plan.protect()
  const width = raw[0]?.length ?? 0
  return {
    cells: raw.map((row, r) => row.map((_, c) => result.cell(ids.cell(r, c)))),
    rowTotals: raw.map((_, r) => result.cell(ids.row(r))),
    columnTotals: Array.from({ length: width }, (_, c) => result.cell(ids.column(c))),
    grandTotal: result.cell(ids.grand),
  }
}

/** What `auditLines` of the contract finds in a published table (the raw counts are not read). */
export function auditTable(_raw: readonly (readonly number[])[], published: ProtectedTable, k: number = SUPPRESSION_K): RecoverableCell[] {
  return auditLines(tableLines(published), k)
}
