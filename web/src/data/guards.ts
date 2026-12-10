// The lines of figures that a reader sees on the guarded screens (S2, S3,
// S4, S17). They go through `findRecoverableCells` (which uses `auditLines`) of the
// contract together, because a reader can combine every screen. This file has
// no suppression rule of its own and does no arithmetic.
//
// Each cell has an id. A figure that two places publish (for example C1 in
// the overview, in the totals row of the outcomes and in the funnel) has one
// id, so the audit links them. Ids:
// - `C1` to `C8`: the counts of the week (overview, totals row of outcomes).
// - `previous C1` to `previous C8`: the counts of the week before.
// - `outcomes <row> <count>`: a cell of the outcomes table (`C1` is "listed").
// - `funnel <count>`: a stage of the funnel.
// - `zone <index> <measure>`, `zone unknown <measure>`: the zone table.
// - `handed`: C3 + C8. No screen shows it, but a reader can add two counts.
//   It is a total of state `no_figure` that two lines share.
// - S17 (leaderboard): a ranked ward has the id of the same ward in zones.json
//   (`zone <index> <measure>`), so the audit links the two files. The rate
//   parts of a ward are the same figures. A partner is `partner <label>`.
//   `flows b2c` and `flows b2b` are the partner channels of flows.json; their
//   sum `partner channels` is published nowhere (state `no_figure`).
import { cell, findRecoverableCells, OUTCOME_COUNT_IDS } from '@council/contracts'
import type { Cell, CountId, Line, RankRow, ZoneMeasure } from '@council/contracts'
import type { Showcase } from './showcase'

export type GuardedScreen = 'S2' | 'S3' | 'S4' | 'S17'
export type GuardedZoneColumn = 'listed' | 'handed_over'

/** The lines of the S2 zone columns. A finding here hides that column only. */
export const ZONE_LINE_NAMES: Record<GuardedZoneColumn, readonly string[]> = {
  listed: ['zones listed'],
  handed_over: ['zones handed_over', 'handed over = C3 + C8'],
}

type Part = [id: string | undefined, cell: Cell]

function line(name: string, parts: Part[], total: Part): Line {
  return { name, parts: parts.map(([, c]) => c), partIds: parts.map(([id]) => id), total: total[1], totalId: total[0] }
}

/** A total that every line names by id. */
function totalPart(id: string, c: Cell): [string, Cell] {
  return [id, c]
}

function zoneParts(data: Showcase, measure: ZoneMeasure): Part[] {
  return [
    ...data.zones.zones.map((z, i): Part => [`zone ${i} ${measure}`, z.measures[measure]]),
    [`zone unknown ${measure}`, data.zones.unknown_area[measure]],
  ]
}

/** C3 + C4 + C5 + C6 + C8 = C1. C4 and C5 are not captured: their sum is the residual. */
function countLine(name: string, prefix: string, counts: Record<CountId, Cell>): Line {
  return line(
    name,
    OUTCOME_COUNT_IDS.map((id): Part => [`${prefix}${id}`, counts[id]]),
    [`${prefix}C1`, counts.C1],
  )
}

/**
 * The zone columns of S2. Every ward of the data is a part, not only the rows
 * on the screen.
 * - Listed: the wards and "Area not known" against C1.
 * - Handed over: the wards and "Area not known" against C3 + C8. Two lines
 *   share the total `handed`: the wards, and C3 and C8.
 */
export function zoneLines(data: Showcase): Line[] {
  const { counts } = data.overview
  const handed = totalPart('handed', cell.noFigure())
  return [
    line('zones listed', zoneParts(data, 'listed'), ['C1', counts.C1]),
    line('zones handed_over', zoneParts(data, 'handed_over'), handed),
    line('handed over = C3 + C8', [['C3', counts.C3], ['C8', counts.C8]], handed),
  ]
}

/**
 * The ranked rows of S17 (leaderboard.json). Every ward of the board, and
 * "Area not known" of zones.json, against the same totals as the ward
 * columns of S2. The rate parts are the same figures as the measures. The
 * partners against the partner channels of flows.json. An empty board has no
 * lines. A ward that is not in zones.json has no id: it is a figure of its
 * own line, so a board that does not match the wards is found as
 * "inconsistent".
 */
export function leaderboardLines(data: Showcase): Line[] {
  const { zones: ranked, partners } = data.leaderboard
  const out: Line[] = []
  if (ranked.length > 0) {
    const index = new Map(data.zones.zones.map((z, i) => [z.name, i]))
    const ward = (label: string, measure: ZoneMeasure) => {
      const i = index.get(label)
      return i === undefined ? undefined : `zone ${i} ${measure}`
    }
    const column = (name: string, measure: 'listed' | 'handed_over', pick: (r: RankRow) => Cell, total: [string, Cell]) =>
      line(
        name,
        [...ranked.map((r): Part => [ward(r.label, measure), pick(r)]), [`zone unknown ${measure}`, data.zones.unknown_area[measure]]],
        total,
      )
    const c1 = totalPart('C1', data.overview.counts.C1)
    const handed = totalPart('handed', cell.noFigure())
    out.push(
      column('leaderboard zones listed', 'listed', (r) => r.measures.listed, c1),
      column('leaderboard zones handed_over', 'handed_over', (r) => r.measures.handed_over, handed),
      column('leaderboard zones rate denominators', 'listed', (r) => r.handover_rate.denominator, c1),
      column('leaderboard zones rate numerators', 'handed_over', (r) => r.handover_rate.numerator, handed),
    )
  }
  if (partners.length > 0) {
    const channels = totalPart('partner channels', cell.noFigure())
    const channel = (id: 'b2c' | 'b2b'): Part => [
      `flows ${id}`,
      data.flows.by_channel.find((c) => c.channel === id)?.exchanges ?? cell.noFigure(),
    ]
    const partner = (pick: (r: RankRow) => Cell) => partners.map((r): Part => [`partner ${r.label}`, pick(r)])
    out.push(
      line('partner channels = b2c + b2b', [channel('b2c'), channel('b2b')], channels),
      line('leaderboard partners handed_over', partner((r) => r.measures.handed_over), channels),
      line('leaderboard partners rate numerators', partner((r) => r.handover_rate.numerator), channels),
    )
  }
  return out
}

/** The lines that each guarded screen shows. A line can be on more than one screen. */
export function screenLines(data: Showcase): Record<GuardedScreen, Line[]> {
  const { counts, previous_week } = data.overview
  const overview = countLine('overview outcomes', '', counts)
  const previous = previous_week ? [countLine('overview previous week', 'previous ', previous_week)] : []

  // S3: rows against "listed", columns against the totals row. The totals row
  // has the ids of the overview. C4 + C5 of a row is its not-captured residual.
  const { rows, total } = data.outcomes
  const at = (r: number, id: string, c: Cell): Part => [`outcomes ${r} ${id}`, c]
  const outcomes: Line[] = rows.map((row, r) =>
    line(`outcomes row ${row.category}`, OUTCOME_COUNT_IDS.map((id) => at(r, id, row.outcomes[id])), at(r, 'C1', row.listed)),
  )
  outcomes.push(countLine('outcomes totals row', '', { ...counts, ...total.outcomes, C1: total.listed }))
  outcomes.push(line('outcomes column listed', rows.map((row, r) => at(r, 'C1', row.listed)), ['C1', total.listed]))
  for (const id of OUTCOME_COUNT_IDS) {
    outcomes.push(line(`outcomes column ${id}`, rows.map((row, r) => at(r, id, row.outcomes[id])), [id, total.outcomes[id]]))
  }

  // S4: each stage is the count of the overview. The week table shows the
  // counts of this week and of the week before.
  const funnel = data.funnel.stages.map((s) =>
    line(`funnel ${s.count_id}`, [[`funnel ${s.count_id}`, s.cell]], [s.count_id, counts[s.count_id]]),
  )

  return {
    S2: [overview, ...zoneLines(data)],
    S3: [overview, ...outcomes],
    S4: [overview, ...previous, ...funnel],
    // S17 shows the ranked wards: the ward lines of S2 are its lines too.
    S17: [...zoneLines(data), ...leaderboardLines(data)],
  }
}

/** Every line of the guarded screens, once each. */
export function allScreenLines(data: Showcase): Line[] {
  const byName = new Map<string, Line>()
  for (const lines of Object.values(screenLines(data))) for (const l of lines) byName.set(l.name, l)
  return [...byName.values()]
}

/** The names of the lines that give away a hidden figure, from the audit of every screen together. */
export function unsafeLineNames(data: Showcase): Set<string> {
  return new Set(findRecoverableCells(allScreenLines(data)))
}

/** The zone columns of S2 whose figures must not be shown. */
export function unsafeZoneColumns(data: Showcase, unsafe: Set<string> = unsafeLineNames(data)): Set<GuardedZoneColumn> {
  const columns = (Object.keys(ZONE_LINE_NAMES) as GuardedZoneColumn[]).filter((c) =>
    ZONE_LINE_NAMES[c].some((name) => unsafe.has(name)),
  )
  return new Set(columns)
}

const ZONE_ONLY: ReadonlySet<string> = new Set(Object.values(ZONE_LINE_NAMES).flat())

/**
 * True when a line of the screen gives away a hidden figure. The screen then
 * shows no figure: it shows the load error card. On S2 only, a zone column is
 * not counted here: S2 hides that column (see `unsafeZoneColumns`).
 */
export function screenIsUnsafe(data: Showcase, screen: GuardedScreen, unsafe: Set<string> = unsafeLineNames(data)): boolean {
  return screenLines(data)[screen].some((l) => !(screen === 'S2' && ZONE_ONLY.has(l.name)) && unsafe.has(l.name))
}
