// The lines of figures that a reader sees on the guarded screens: silo KD
// (S2, S3, S4), silo KE (S17) and silo KG (S5, S6, S7, S8, S16). They go
// through `findRecoverableCells` (which uses `auditLines`) of the contract
// together, because a reader can combine every screen. This file has no
// suppression rule of its own and does no arithmetic.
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
//   S5 shows `handed` as the exchanges of the week (flows frequency).
// Ids of silo KG:
// - `flows <material> <channel>`, `flows material <material>`: the flows table.
// - `flows channel <channel>`: the exchanges of a channel. p2p is C3; b2c,
//   b2b and recycling point together are C8 (the published model of the
//   builder and of the fixtures).
// - `flows week <date>`: the exchanges of a week. The week of the snapshot is
//   `handed`; the week before is `previous C3` + `previous C8`.
// - `flytipping reports`: the TruCycle reports of the week (the last week of
//   the trend). The wards of the fly-tipping file have the zone ids above.
// - `chain <stage id>`: a stage of the bulky waste chain. `offered` is C1,
//   `reused_or_recycled` is `handed`, `flytipping_reports` is
//   `flytipping reports`. A council stage is not a TruCycle figure: no line.
import { cell, EXCHANGE_CHANNELS, findRecoverableCells, OUTCOME_COUNT_IDS } from '@council/contracts'
import type { Cell, CountId, Line, RankRow, ZoneMeasure } from '@council/contracts'
import type { Showcase } from './showcase'

export type GuardedScreen = 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7' | 'S8' | 'S16' | 'S17'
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

/** The cell of the week of the snapshot in a list of weeks, if the list has it. */
function thisWeek<T extends { week_start: string }>(data: Showcase, list: readonly T[]): T | undefined {
  return list.find((w) => w.week_start === data.manifest.week_start)
}

/** The Monday before a Monday (a date, "2026-11-30" gives "2026-11-23"). Date arithmetic only. */
function weekBefore(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
}

const FLYTIPPING_WEEK = 'flytipping reports'

function flytippingWeekCell(data: Showcase): Cell {
  return thisWeek(data, data.flytipping.trend)?.reports ?? cell.noFigure()
}

function channelCell(data: Showcase, channel: string): Cell {
  return data.flows.by_channel.find((c) => c.channel === channel)?.exchanges ?? cell.noFigure()
}

/**
 * The zone measures of S7 that S2 does not show: fly-tipping reports against
 * the reports of the week, and recycling point use against the recycling
 * point channel of flows.
 */
export function moreZoneLines(data: Showcase): Line[] {
  return [
    line('zones flytipping_reports', zoneParts(data, 'flytipping_reports'), [FLYTIPPING_WEEK, flytippingWeekCell(data)]),
    line('zones recycling_point_use', zoneParts(data, 'recycling_point_use'), [
      'flows channel recycling_point',
      channelCell(data, 'recycling_point'),
    ]),
  ]
}

/**
 * The lines of S5. The table of materials by channel (rows, columns, and
 * the totals against C3 + C8), the channels against C3 and C8, and the
 * exchanges of each week.
 */
export function flowLines(data: Showcase): Line[] {
  const { counts, previous_week } = data.overview
  const { by_channel, by_material, frequency } = data.flows
  const handed: Part = ['handed', cell.noFigure()]
  const channelPart = (ch: string): Part => [`flows channel ${ch}`, channelCell(data, ch)]
  const lines: Line[] = [
    line('flows p2p = C3', [channelPart('p2p')], ['C3', counts.C3]),
    line('flows partner channels = C8', [channelPart('b2c'), channelPart('b2b'), channelPart('recycling_point')], ['C8', counts.C8]),
    line('flows channels = C3 + C8', by_channel.map((c) => channelPart(c.channel)), handed),
  ]
  if (by_material.length > 0) {
    const at = (m: string, ch: string, c: Cell): Part => [`flows ${m} ${ch}`, c]
    for (const row of by_material) {
      lines.push(
        line(
          `flows row ${row.material}`,
          EXCHANGE_CHANNELS.map((ch) => at(row.material, ch, row.by_channel[ch])),
          [`flows material ${row.material}`, row.total],
        ),
      )
    }
    for (const ch of EXCHANGE_CHANNELS) {
      lines.push(line(`flows column ${ch}`, by_material.map((row) => at(row.material, ch, row.by_channel[ch])), channelPart(ch)))
    }
    lines.push(line('flows materials = C3 + C8', by_material.map((row): Part => [`flows material ${row.material}`, row.total]), handed))
  }
  const week = (w: { week_start: string; exchanges: Cell }): Part => [`flows week ${w.week_start}`, w.exchanges]
  const current = thisWeek(data, frequency)
  if (current) lines.push(line(`flows week ${current.week_start}`, [week(current)], handed))
  const before = frequency.find((w) => w.week_start === weekBefore(data.manifest.week_start))
  if (before && previous_week) {
    lines.push(
      line(`flows week ${before.week_start}`, [['previous C3', previous_week.C3], ['previous C8', previous_week.C8]], week(before)),
    )
  }
  return lines
}

/** The lines of S8: the TruCycle reports of each ward and of "Area not known" against the reports of the week. */
export function flytippingLines(data: Showcase): Line[] {
  const index = new Map(data.zones.zones.map((z, i) => [z.zone_code, i]))
  const parts = data.flytipping.reports_by_zone.map(
    (r): Part => [
      index.has(r.zone_code) ? `zone ${index.get(r.zone_code)} flytipping_reports` : `flytipping zone ${r.zone_code}`,
      r.reports,
    ],
  )
  parts.push(['zone unknown flytipping_reports', data.zones.unknown_area.flytipping_reports])
  return [line('flytipping by zone', parts, [FLYTIPPING_WEEK, flytippingWeekCell(data)])]
}

/** The stages of S16 that repeat a TruCycle figure of another screen. */
export function chainLines(data: Showcase): Line[] {
  const { counts } = data.overview
  const targets: Record<string, Part> = {
    offered: ['C1', counts.C1],
    reused_or_recycled: ['handed', cell.noFigure()],
    flytipping_reports: [FLYTIPPING_WEEK, flytippingWeekCell(data)],
  }
  return data.chain.stages.flatMap((stage) => {
    const target = targets[stage.id]
    if (!target || stage.source !== 'trucycle') return []
    return [line(`chain ${stage.id}`, [[`chain ${stage.id}`, stage.cell]], target)]
  })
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

  const zones = [...zoneLines(data), ...moreZoneLines(data)]
  return {
    S2: [overview, ...zoneLines(data)],
    S3: [overview, ...outcomes],
    S4: [overview, ...previous, ...funnel],
    // S17 shows the ranked wards: the ward lines of S2 are its lines too.
    S17: [...zoneLines(data), ...leaderboardLines(data)],
    S5: flowLines(data),
    S6: [overview],
    S7: zones,
    S8: [...flytippingLines(data), ...zones.filter((l) => l.name === 'zones flytipping_reports')],
    S16: chainLines(data),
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
  // Only S2 hides a zone column in place of the screen. S7 shows every zone
  // measure, so a zone finding stops S7.
  return screenLines(data)[screen].some((l) => !(screen === 'S2' && ZONE_ONLY.has(l.name)) && unsafe.has(l.name))
}
