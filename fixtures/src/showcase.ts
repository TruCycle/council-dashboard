/**
 * The showcase: one ready-made snapshot of one council, for the sample screens.
 * Every value is synthetic.
 *
 * ONE RAW MODEL. `showcaseRaw` holds every raw count. Each published cell of
 * `showcase` is made from it with `cellFromCount` and `protectTable` of the
 * contract. No published cell is typed by hand, so the files cannot disagree.
 *
 * WHAT EACH TOTAL MEANS (week of Monday 30 November 2026)
 * - C1 `listed`: items listed in the week. It is the sum of the categories,
 *   and the sum of the 12 wards and the unknown area.
 * - C3: items handed over to a neighbour. It is the `p2p` channel.
 * - C8: items handed over by a partner, drop-off or recycling-point route. It
 *   is the `b2c`, `b2b` and `recycling_point` channels together.
 * - Handed over (all routes) = C3 + C8 = every exchange of `flows`. The zone
 *   measure `handed_over` is this number for each ward.
 * - C5: the raw count of items that stayed with their owner. The resident app
 *   does not record it yet, so C4 and C5 are published as `not_captured`.
 * - Zone measure `recycling_point_use`: the `recycling_point` channel for each
 *   ward. Zone measure `flytipping_reports`: the reports of the week for each
 *   ward. The unknown area is in every measure, so each measure adds up to
 *   the figure of the council.
 * - Partners: the `b2c` and `b2b` handovers for each partner.
 * - Weeks: the same counts for the three weeks before.
 *
 * SUPPRESSION (the rules of contract 1.2 only)
 * - Tables (outcomes, flows): `protectTable`. Rows, columns and every total
 *   are protected. The outcomes table gives the residual C4 + C5 of each row
 *   (not captured, but a screen can work it out as "listed" minus the parts),
 *   so the residual is protected like a cell (review finding S2).
 * - A list against a figure of another file (wards against C1, partners
 *   against the partner channels): `protectList` with `fixedTotal`. The total
 *   stays exact, because other files repeat it, so the list hides more parts.
 * - The four-week figure for fly-tipping reports in council data: one week of
 *   the trend is suppressed. A second hidden week would spoil the trend, so
 *   here the closing figure is a `partial_total`.
 * - Every published figure that another file repeats is checked against that
 *   file here. A mismatch stops the build of the fixtures.
 */
import {
  categoryGroups,
  cell,
  cellFromCount,
  CONTRACT_VERSION,
  EXCHANGE_CHANNELS,
  findRecoverableCells,
  MATERIAL_TYPES,
  protectList,
  protectTable,
  ratePercent,
  SNAPSHOT_FILES,
  snapshotId,
  SUPPRESSION_K,
  ZONE_MEASURES,
  type AccountBand,
  type Cell,
  type Chain,
  type CouncilData,
  type CouncilFigure,
  type CountId,
  type ExchangeChannel,
  type Exports,
  type Flows,
  type FlyTipping,
  type Funnel,
  type Leaderboard,
  type Manifest,
  type MaterialType,
  type Operations,
  type OutcomeCountId,
  type OutcomeRow,
  type Outcomes,
  type Overview,
  type RankRow,
  type Rate,
  type Role,
  type SnapshotFile,
  type UploadRecord,
  type ZoneMeasure,
  type Zones,
} from '@council/contracts'
import { BOUNDARY_VERSION, makeWardBoundaries, type WardBoundaries } from './boundary-grid'
import { COUNCIL_A, COUNCIL_A_BOUNDARY_ORIGIN } from './council-a'

const council = COUNCIL_A
const WEEK = '2026-11-30'

export interface ShowcaseSnapshot {
  manifest: Manifest
  overview: Overview
  outcomes: Outcomes
  funnel: Funnel
  flows: Flows
  zones: Zones
  flytipping: FlyTipping
  chain: Chain
  leaderboard: Leaderboard
  councilData: CouncilData
  exports: Exports
  operations: Operations
}

// ---------------------------------------------------------------------------
// The raw model: the only numbers that are typed by hand
// ---------------------------------------------------------------------------

type ChannelCounts = Record<ExchangeChannel, number>
type CohortCounts = Record<'C1' | OutcomeCountId, number>
type ZoneCounts = Record<ZoneMeasure, number>

interface RawWeek {
  week_start: string
  C1: number
  C3: number
  C6: number
  C7: number
  C8: number
  flytipping_reports: number
}

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0)
const channels = (p2p: number, b2c: number, b2b: number, recycling_point: number): ChannelCounts => ({
  p2p,
  b2c,
  b2b,
  recycling_point,
})

/**
 * Every recorded handover of the week, by item category, material and channel.
 * A category can have more than one material. As in the fixture events, the
 * category fixes the material group (review 5 BLK-A): the published
 * `category_groups` are Furniture (wood, furniture), White goods (metal),
 * Small electricals (electricals), Mattresses (textiles) and Other bulky
 * (mixed, other).
 */
const exchanges: { category: string; material: MaterialType; by_channel: ChannelCounts }[] = [
  { category: 'Furniture', material: 'wood', by_channel: channels(38, 12, 5, 6) },
  { category: 'Furniture', material: 'furniture', by_channel: channels(14, 7, 0, 0) },
  { category: 'White goods', material: 'metal', by_channel: channels(16, 9, 0, 8) },
  { category: 'Small electricals', material: 'electricals', by_channel: channels(14, 0, 7, 9) },
  { category: 'Mattresses', material: 'textiles', by_channel: channels(4, 0, 0, 0) },
  { category: 'Other bulky', material: 'mixed', by_channel: channels(8, 6, 0, 0) },
  { category: 'Other bulky', material: 'other', by_channel: channels(3, 0, 0, 0) },
]

/** The items of each category with no handover: C4, C5 and C6. */
const notHandedOver: { category: string; C4: number; C5: number; C6: number }[] = [
  { category: 'Furniture', C4: 0, C5: 27, C6: 79 },
  { category: 'White goods', C4: 0, C5: 12, C6: 34 },
  { category: 'Small electricals', C4: 0, C5: 8, C6: 23 },
  { category: 'Mattresses', C4: 0, C5: 6, C6: 28 },
  { category: 'Other bulky', C4: 0, C5: 5, C6: 24 },
]

/** Listed items that were matched with a taker (a stage, not an outcome). */
const MATCHED = 203

/** One row for each ward, in ward order. Then the events with no ward. */
const wardRows: readonly (readonly [listed: number, handedOver: number, flytipping: number, recyclingPoint: number])[] = [
  [58, 21, 5, 5],
  [41, 14, 3, 0],
  [73, 27, 6, 3],
  [29, 9, 0, 0],
  [44, 15, 2, 6],
  [17, 2, 0, 0],
  [52, 18, 5, 7],
  [26, 15, 1, 0],
  [39, 24, 4, 2],
  [2, 1, 0, 0],
  [19, 12, 3, 0],
  [3, 2, 0, 0],
]
const unknownAreaRow = [9, 6, 2, 0] as const

/** Partner handovers (b2c and b2b), in the order of the partners of the council. */
const partnerHandovers = [19, 14, 8, 5]

/** The three weeks before, oldest first. */
const earlierWeeks: RawWeek[] = [
  { week_start: '2026-11-09', C1: 371, C3: 142, C6: 52, C7: 250, C8: 91, flytipping_reports: 4 },
  { week_start: '2026-11-16', C1: 402, C3: 147, C6: 71, C7: 262, C8: 92, flytipping_reports: 34 },
  { week_start: '2026-11-23', C1: 389, C3: 131, C6: 96, C7: 241, C8: 83, flytipping_reports: 29 },
]

/** Counts of the listed items of the week that show a pattern. */
const patterns = { weekend_listings: 169, matched_48h: 128, month_end_listings: 111 }

/** A week share of the council's own bulky waste file. Not a TruCycle count. */
const COUNCIL_BULKY_COLLECTIONS = 540

// ---------------------------------------------------------------------------
// The raw model: sums of the numbers above
// ---------------------------------------------------------------------------

const zoneCounts = ([listed, handed_over, flytipping_reports, recycling_point_use]: readonly number[]): ZoneCounts => ({
  listed: listed ?? 0,
  handed_over: handed_over ?? 0,
  flytipping_reports: flytipping_reports ?? 0,
  recycling_point_use: recycling_point_use ?? 0,
})

const byCategory = notHandedOver.map(({ category, C4, C5, C6 }) => {
  const own = exchanges.filter((e) => e.category === category).map((e) => e.by_channel)
  const C3 = sum(own.map((c) => c.p2p))
  const C8 = sum(own.map((c) => c.b2c + c.b2b + c.recycling_point))
  const counts: CohortCounts = { C1: C3 + C4 + C5 + C6 + C8, C3, C4, C5, C6, C8 }
  return { category, counts }
})

const byMaterial = MATERIAL_TYPES.map((material) => {
  const own = exchanges.filter((e) => e.material === material).map((e) => e.by_channel)
  const of = (ch: ExchangeChannel): number => sum(own.map((c) => c[ch]))
  return { material, by_channel: channels(of('p2p'), of('b2c'), of('b2b'), of('recycling_point')) }
})

const cohortSum = (id: 'C1' | OutcomeCountId): number => sum(byCategory.map((row) => row.counts[id]))
const counts = {
  C1: cohortSum('C1'),
  C3: cohortSum('C3'),
  C4: cohortSum('C4'),
  C5: cohortSum('C5'),
  C6: cohortSum('C6'),
  C7: MATCHED,
  C8: cohortSum('C8'),
}

const byWard = council.zones.map((zone, i) => ({ zone_code: zone.zone_code, ...zoneCounts(wardRows[i] ?? []) }))
const unknownArea = zoneCounts(unknownAreaRow)

const thisWeek: RawWeek = {
  week_start: WEEK,
  C1: counts.C1,
  C3: counts.C3,
  C6: counts.C6,
  C7: counts.C7,
  C8: counts.C8,
  flytipping_reports: sum(byWard.map((w) => w.flytipping_reports)) + unknownArea.flytipping_reports,
}
const byWeek: RawWeek[] = [...earlierWeeks, thisWeek]

/**
 * The raw counts behind the showcase, before suppression. For tests only:
 * never publish it. C2 has no raw count, because the resident app does not
 * record the check yet.
 */
export const showcaseRaw = {
  week_start: WEEK,
  /** The cohort of the week. The sum rule holds. */
  counts,
  /** Category by outcome. Each row keeps the sum rule. */
  by_category: byCategory,
  /** Every handover, by category, material and channel. */
  exchanges,
  /** Material by channel. */
  by_material: byMaterial,
  /** Ward by measure. */
  by_ward: byWard,
  /** The events with no ward, by measure. */
  unknown_area: unknownArea,
  by_partner: council.partners.map((partner, i) => ({ label: partner.label, handed_over: partnerHandovers[i] ?? 0 })),
  /** Oldest first. The last week is the week of the snapshot. */
  by_week: byWeek,
  patterns,
}

// ---------------------------------------------------------------------------
// From raw counts to published cells
// ---------------------------------------------------------------------------

/** The counts that the resident app does not record yet. */
const NOT_CAPTURED: readonly CountId[] = ['C2', 'C4', 'C5']

function published(id: CountId, rawCount: number): Cell {
  return NOT_CAPTURED.includes(id) ? cell.notCaptured() : cellFromCount(rawCount)
}

/**
 * The percent is given only when both parts are published exactly. It is
 * ratePercent of the contract, the rule of the builder and the web guard.
 */
function rate(numerator: Cell, denominator: Cell): Rate {
  const top = numerator.state === 'value' ? numerator.value : numerator.state === 'zero' ? 0 : null
  const percent = top !== null && denominator.state === 'value' ? ratePercent(top, denominator.value) : null
  return { numerator, denominator, percent }
}

/** Stops the build when a figure that two files publish is not the same cell. */
function sameCell(name: string, a: Cell, b: Cell): void {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${name}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`)
  }
}

/**
 * The cells of a list whose total is a figure of another file. This is
 * `protectList` of the contract with a fixed total: the total is published
 * exactly elsewhere, so only parts are hidden. `total` is that published cell.
 */
function listAgainst(name: string, rawCounts: readonly number[], total: Cell): Cell[] {
  const list = protectList(rawCounts, { fixedTotal: true })
  sameCell(name, list.total, total)
  return list.parts
}

/**
 * A total of parts that are published as they are. If the exact total would
 * give away a suppressed part, it is a `partial_total` of the visible parts.
 */
function closingFigure(name: string, parts: Cell[], rawTotal: number): Cell {
  const exact = cellFromCount(rawTotal)
  if (findRecoverableCells([{ name, parts, total: exact }]).length === 0) return exact
  return cell.partialTotal(sum(parts.map((c) => (c.state === 'value' ? c.value : 0))))
}

// ---------------------------------------------------------------------------
// Overview, outcomes, funnel
// ---------------------------------------------------------------------------

const cohortCells = (week: Omit<RawWeek, 'week_start' | 'flytipping_reports'>): Record<CountId, Cell> => ({
  C1: published('C1', week.C1),
  C2: cell.notCaptured(),
  C3: published('C3', week.C3),
  C4: cell.notCaptured(),
  C5: cell.notCaptured(),
  C6: published('C6', week.C6),
  C7: published('C7', week.C7),
  C8: published('C8', week.C8),
})

const countCells = cohortCells(counts)
const handedOverCell = cellFromCount(counts.C3 + counts.C8)
const previousWeek = earlierWeeks.at(-1)

const overview: Overview = {
  counts: countCells,
  previous_week: previousWeek ? cohortCells(previousWeek) : null,
  rates: {
    pass: rate(countCells.C2, countCells.C1),
    peer_handover: rate(countCells.C3, countCells.C1),
    overall_handover: rate(handedOverCell, countCells.C1),
  },
}

/**
 * The outcomes table that is published: C3, C6 and C8 for each category. C4
 * and C5 are not captured, but "listed" minus the parts is their sum, so that
 * sum is the residual of each row and is protected like a cell (finding S2).
 * The row totals are "listed". The totals row is the overview of the week.
 */
const OUTCOME_COLUMNS = ['C3', 'C6', 'C8'] as const
const outcomeTable = protectTable(
  byCategory.map((row) => OUTCOME_COLUMNS.map((id) => row.counts[id])),
  { residual: byCategory.map((row) => row.counts.C4 + row.counts.C5) },
)
sameCell('outcomes grand total', outcomeTable.grandTotal, countCells.C1)
OUTCOME_COLUMNS.forEach((id, c) => sameCell(`outcomes column ${id}`, outcomeTable.columnTotals[c] ?? cell.noFigure(), countCells[id]))

function outcomeRow(category: string, listed: Cell, cells: readonly Cell[]): OutcomeRow {
  const at = (id: (typeof OUTCOME_COLUMNS)[number]): Cell => cells[OUTCOME_COLUMNS.indexOf(id)] ?? cell.suppressed()
  return {
    category,
    listed,
    outcomes: { C3: at('C3'), C4: cell.notCaptured(), C5: cell.notCaptured(), C6: at('C6'), C8: at('C8') },
  }
}

const outcomes: Outcomes = {
  rows: byCategory.map((row, i) =>
    outcomeRow(row.category, outcomeTable.rowTotals[i] ?? cell.suppressed(), outcomeTable.cells[i] ?? []),
  ),
  total: outcomeRow('All categories', outcomeTable.grandTotal, outcomeTable.columnTotals),
}

const funnel: Funnel = {
  stages: (['C1', 'C2', 'C7', 'C3', 'C8'] as const).map((id) => ({ count_id: id, cell: countCells[id] })),
}

// ---------------------------------------------------------------------------
// Exchange flows
// ---------------------------------------------------------------------------

const flowTable = protectTable(byMaterial.map((row) => EXCHANGE_CHANNELS.map((ch) => row.by_channel[ch])))

const flows: Flows = {
  by_channel: EXCHANGE_CHANNELS.map((channel, i) => ({
    channel,
    exchanges: flowTable.columnTotals[i] ?? cell.suppressed(),
  })),
  by_material: byMaterial.map((row, r) => ({
    material: row.material,
    by_channel: Object.fromEntries(
      EXCHANGE_CHANNELS.map((ch, c) => [ch, flowTable.cells[r]?.[c] ?? cell.suppressed()]),
    ) as Record<ExchangeChannel, Cell>,
    total: flowTable.rowTotals[r] ?? cell.suppressed(),
  })),
  // Oldest first. Every exchange of the week: C3 + C8.
  frequency: byWeek.map((week) => ({ week_start: week.week_start, exchanges: cellFromCount(week.C3 + week.C8) })),
  // Contract 1.4: the groups of the exchanges. C3 is the p2p channel, C8 the others.
  category_groups: categoryGroups(
    exchanges.flatMap((e) =>
      EXCHANGE_CHANNELS.map((channel) => ({
        category: e.category,
        material: e.material,
        channel,
        outcome: channel === 'p2p' ? ('C3' as const) : ('C8' as const),
        count: e.by_channel[channel],
      })),
    ),
  ),
}

// ---------------------------------------------------------------------------
// Zones, fly-tipping
// ---------------------------------------------------------------------------

/**
 * The figure of the council that each zone measure adds up to, as another
 * file publishes it: C1, C3 + C8 (a reader adds two exact counts), the
 * fly-tipping reports of the week, and the recycling-point channel of flows.
 */
const zoneTotals: Record<ZoneMeasure, Cell> = {
  listed: countCells.C1,
  handed_over: handedOverCell,
  flytipping_reports: cellFromCount(thisWeek.flytipping_reports),
  recycling_point_use: flows.by_channel.find((c) => c.channel === 'recycling_point')?.exchanges ?? cell.noFigure(),
}

/** For each measure: the cells of the 12 wards, then the cell of the unknown area. */
const zoneCells = Object.fromEntries(
  ZONE_MEASURES.map((measure) => [
    measure,
    listAgainst(`zones ${measure}`, [...byWard.map((w) => w[measure]), unknownArea[measure]], zoneTotals[measure]),
  ]),
) as Record<ZoneMeasure, Cell[]>

function zoneMeasures(index: number): Record<ZoneMeasure, Cell> {
  return Object.fromEntries(
    ZONE_MEASURES.map((measure) => [measure, zoneCells[measure][index] ?? cell.suppressed()]),
  ) as Record<ZoneMeasure, Cell>
}

const zones: Zones = {
  layer: 'ward',
  boundary_version: BOUNDARY_VERSION,
  zones: council.zones.map((zone, i) => ({ zone_code: zone.zone_code, name: zone.name, measures: zoneMeasures(i) })),
  unknown_area: zoneMeasures(council.zones.length),
}

const UPLOAD = {
  reuseShopQ3: 'upl-a-0001',
  bulkyOctV1: 'upl-a-0002',
  bulkyOctV2: 'upl-a-0003',
  reuseShopNov: 'upl-a-0004',
  bulkyNov: 'upl-a-0005',
  flytippingWeek: 'upl-a-0006',
} as const

/** A figure of the council's own upload. It is not a TruCycle count and not a cell. */
function figure(label: string, value: number, unit: string, upload_id: string, version = 1): CouncilFigure {
  return { label, value, unit, source: 'council_upload', upload_id, version }
}

const trend = byWeek.map((week) => ({
  week_start: week.week_start,
  reports: cellFromCount(week.flytipping_reports),
}))

const flytipping: FlyTipping = {
  reports_by_zone: zones.zones.map((z) => ({
    zone_code: z.zone_code,
    name: z.name,
    reports: z.measures.flytipping_reports,
  })),
  // Oldest first.
  trend,
  clearance: [
    figure('Logged by council', 26, 'reports', UPLOAD.flytippingWeek),
    figure('Marked cleared', 19, 'reports', UPLOAD.flytippingWeek),
    figure('Median days to clear', 4, 'days', UPLOAD.flytippingWeek),
  ],
}

// ---------------------------------------------------------------------------
// Bulky waste chain, leaderboard
// ---------------------------------------------------------------------------

const chain: Chain = {
  stages: [
    { id: 'offered', label: 'Offered for reuse', cell: countCells.C1, source: 'trucycle' },
    { id: 'reused_or_recycled', label: 'Reused or recycled via the app', cell: handedOverCell, source: 'trucycle' },
    {
      id: 'bulky_collections',
      label: 'Bulky collections booked',
      cell: cellFromCount(COUNCIL_BULKY_COLLECTIONS),
      source: 'council_upload',
    },
    {
      id: 'flytipping_reports',
      label: 'Fly-tipping reports',
      cell: cellFromCount(thisWeek.flytipping_reports),
      source: 'trucycle',
    },
  ],
  // Counts of the listed items of the week.
  patterns: [
    { id: 'weekend_listings', label: 'Listings made at the weekend', cell: cellFromCount(patterns.weekend_listings) },
    { id: 'matched_48h', label: 'Items matched in 48 hours', cell: cellFromCount(patterns.matched_48h) },
    {
      id: 'month_end_listings',
      label: 'Listings near the end of a month',
      cell: cellFromCount(patterns.month_end_listings),
    },
    { id: 'bulky_room_estates', label: 'Listings from estates with a bulky room', cell: cell.notCaptured() },
  ],
}

/**
 * The ward ranking uses published figures only, so the order shows nothing
 * that is hidden. Wards with a published rate are first, best rate first
 * (then more listed items first). Wards with no published rate are last: in
 * the order of their published "listed" count, then in ward order.
 */
const zoneRanks: RankRow[] = zones.zones
  .map((zone, wardOrder) => {
    const { listed, handed_over } = zone.measures
    return { label: zone.name, measures: { listed, handed_over }, handover_rate: rate(handed_over, listed), wardOrder }
  })
  .sort((a, b) => {
    const shown = (c: Cell): number => (c.state === 'value' ? c.value : -1)
    const hasRate = (r: Rate): number => (r.percent === null ? 0 : 1)
    return (
      hasRate(b.handover_rate) - hasRate(a.handover_rate) ||
      (b.handover_rate.percent ?? 0) - (a.handover_rate.percent ?? 0) ||
      shown(b.measures.listed) - shown(a.measures.listed) ||
      a.wardOrder - b.wardOrder
    )
  })
  .map(({ label, measures, handover_rate }, i) => ({ rank: i + 1, label, measures, handover_rate }))

/**
 * Partner handovers against the b2c and b2b channels of `flows`. A reader can
 * add the two channels, so their sum is a fixed total (the worst case, also
 * when a channel is hidden).
 */
const partnerCells = listAgainst(
  'partners',
  partnerHandovers,
  cellFromCount(sum(byMaterial.map((m) => m.by_channel.b2c + m.by_channel.b2b))),
)

const leaderboard: Leaderboard = {
  council_position: { position: 7, of: 12, quartile: 3 },
  zones: zoneRanks,
  // In the order of the raw model, which is most handovers first. A partner
  // has no "listed" count, so it has no rate.
  partners: council.partners.map((partner, i) => {
    const handed_over = partnerCells[i] ?? cell.suppressed()
    return {
      rank: i + 1,
      label: partner.label,
      measures: { listed: cell.noFigure(), handed_over },
      handover_rate: rate(handed_over, cell.noFigure()),
    }
  }),
  // Off until owner decision D-35 and the DPIA.
  accounts: { enabled: false, rows: null },
}

const ACCOUNT_CODE_NAMES: readonly [string, AccountBand][] = [
  ['Quiet Otter', '20 or more'],
  ['Tall Birch', '10 to 19'],
  ['Red Lantern', '10 to 19'],
  ['Soft Harbour', '5 to 9'],
  ['Pale Comet', '5 to 9'],
  ['Brisk Lichen', '5 to 9'],
  ['Calm Pebble', '5 to 9'],
  ['Amber Thimble', '5 to 9'],
  ['Still Lagoon', '5 to 9'],
  ['Green Anvil', '1 to 4'],
  ['Mild Sparrow', '1 to 4'],
  ['Dusty Clover', '1 to 4'],
  ['Plain Marble', '1 to 4'],
  ['Late Willow', '1 to 4'],
  ['Kind Beacon', '1 to 4'],
  ['Grey Feather', '1 to 4'],
  ['Slow Ember', '1 to 4'],
  ['Round Acorn', '1 to 4'],
  ['Bright Kettle', '1 to 4'],
  ['Neat Compass', '1 to 4'],
]

/**
 * A synthetic accounts board of 20 opted-in accounts (MIN_ACCOUNTS_FOR_BOARD).
 * It is not part of `showcase`. Use it in place of `leaderboard.accounts` to
 * draw the board behind its flag. The code names are invented.
 */
export const showcaseAccountsBoard: Leaderboard['accounts'] = {
  enabled: true,
  rows: ACCOUNT_CODE_NAMES.map(([name, band], i) => ({ rank: i + 1, code_name: `Resident · ${name}`, band })),
}

// ---------------------------------------------------------------------------
// Council data, exports, operations
// ---------------------------------------------------------------------------

const OFFICER: Role = 'officer'
/** An invented name for the return that the council also reports to. */
const RETURN_NAME = 'Sample Waste Return'

/** Newest first. */
const uploads: UploadRecord[] = [
  {
    upload_id: UPLOAD.flytippingWeek,
    dataset: 'flytipping_clearance',
    // Monday to Sunday.
    period_start: '2026-11-30',
    period_end: '2026-12-06',
    source_system: 'Street cleansing log',
    reported_to: 'None',
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-12-06T20:15:00Z',
    version: 1,
    status: 'accepted',
    row_count: 12,
  },
  {
    upload_id: UPLOAD.bulkyNov,
    dataset: 'bulky_waste_collections',
    period_start: '2026-11-01',
    period_end: '2026-11-30',
    source_system: 'Contractor monthly report',
    reported_to: RETURN_NAME,
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-12-03T09:30:00Z',
    version: 1,
    status: 'accepted',
    row_count: 12,
  },
  {
    upload_id: UPLOAD.reuseShopNov,
    dataset: 'reuse_shop_tonnage',
    period_start: '2026-11-01',
    period_end: '2026-11-30',
    source_system: 'Reuse shop weighbridge',
    reported_to: RETURN_NAME,
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-12-02T14:05:00Z',
    version: 1,
    status: 'accepted',
    row_count: 2,
  },
  {
    upload_id: UPLOAD.bulkyOctV2,
    dataset: 'bulky_waste_collections',
    period_start: '2026-10-01',
    period_end: '2026-10-31',
    source_system: 'Contractor monthly report',
    reported_to: RETURN_NAME,
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-11-12T11:20:00Z',
    version: 2,
    status: 'accepted',
    row_count: 12,
  },
  {
    upload_id: UPLOAD.bulkyOctV1,
    dataset: 'bulky_waste_collections',
    period_start: '2026-10-01',
    period_end: '2026-10-31',
    source_system: 'Contractor monthly report',
    reported_to: RETURN_NAME,
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-11-04T16:45:00Z',
    version: 1,
    status: 'replaced',
    row_count: 12,
  },
  {
    upload_id: UPLOAD.reuseShopQ3,
    dataset: 'reuse_shop_tonnage',
    period_start: '2026-07-01',
    period_end: '2026-09-30',
    source_system: 'Reuse shop weighbridge',
    reported_to: RETURN_NAME,
    uploaded_by_role: OFFICER,
    uploaded_at: '2026-10-20T13:10:00Z',
    version: 1,
    status: 'rejected',
    row_count: 6,
  },
]

const councilData: CouncilData = {
  uploads,
  // Two sources, two columns. No combined total. The TruCycle counts are for
  // the four listing weeks of `by_week`. The council figures are for November.
  comparisons: [
    // `figure` (contract 1.3): the id of the same figure in the other files.
    { label: 'Bulky items listed for reuse', trucycle: cellFromCount(sum(byWeek.map((w) => w.C1))), council: null, figure: 'listed_4_weeks' },
    {
      label: 'Bulky waste collections booked',
      trucycle: cell.noFigure(),
      council: figure('Bulky waste collections booked', 2310, 'bookings', UPLOAD.bulkyNov),
    },
    {
      label: 'Items handed over (all routes)',
      trucycle: closingFigure(
        'four weeks handed over',
        flows.frequency.map((f) => f.exchanges),
        sum(byWeek.map((w) => w.C3 + w.C8)),
      ),
      council: null,
      figure: 'handed_over_4_weeks',
    },
    {
      label: 'Reuse shop throughput',
      trucycle: cell.noFigure(),
      council: figure('Reuse shop throughput', 18.4, 'tonnes', UPLOAD.reuseShopNov),
    },
    {
      label: 'Fly-tipping reports',
      // One week of the trend is suppressed, so this is "94+".
      trucycle: closingFigure(
        'four weeks fly-tipping',
        trend.map((t) => t.reports),
        sum(byWeek.map((w) => w.flytipping_reports)),
      ),
      council: null,
      figure: 'flytipping_reports_4_weeks',
    },
  ],
}

/** Newest first. */
const exportsFile: Exports = {
  history: [
    {
      exported_at: '2026-11-30T14:40:00Z',
      snapshot_id: snapshotId('2026-11-23', 1),
      file: 'sample-borough_flytipping_2026-W48_v1.csv',
      by_role: OFFICER,
    },
    {
      exported_at: '2026-11-30T09:12:00Z',
      snapshot_id: snapshotId('2026-11-23', 1),
      file: 'sample-borough_outcomes_2026-W48_v1.csv',
      by_role: OFFICER,
    },
    {
      exported_at: '2026-11-24T11:05:00Z',
      snapshot_id: snapshotId('2026-11-16', 2),
      file: 'sample-borough_flows_2026-W47_v2.csv',
      by_role: OFFICER,
    },
  ],
}

const operations: Operations = {
  builder_run: {
    started_at: '2026-12-07T05:56:00Z',
    finished_at: '2026-12-07T06:00:00Z',
    events_read: 9412,
    events_rejected: 0,
    sum_rule_passed: true,
  },
  isolation_tests: ['ISO-01', 'ISO-02', 'ISO-03', 'ISO-04', 'ISO-05', 'ISO-06'].map((id) => ({ id, passed: true })),
}

const manifest: Manifest = {
  contract_version: CONTRACT_VERSION,
  council: { id: council.id, name: council.name },
  snapshot_id: snapshotId(WEEK, 1),
  week_start: WEEK,
  cutoff_at: '2026-12-07T00:00:00Z',
  published_at: '2026-12-07T06:00:00Z',
  next_snapshot_at: '2026-12-14T06:00:00Z',
  method_version: 'v1',
  boundary_version: BOUNDARY_VERSION,
  suppression_k: SUPPRESSION_K,
  synthetic: true,
  revision: 1,
  files: [...SNAPSHOT_FILES],
}

export const showcase: ShowcaseSnapshot = {
  manifest,
  overview,
  outcomes,
  funnel,
  flows,
  zones,
  flytipping,
  chain,
  leaderboard,
  councilData,
  exports: exportsFile,
  operations,
}

/** The showcase by snapshot file name, as the Worker serves it. */
export const showcaseFiles: Record<SnapshotFile, ShowcaseSnapshot[keyof ShowcaseSnapshot]> = {
  'manifest.json': manifest,
  'overview.json': overview,
  'outcomes.json': outcomes,
  'funnel.json': funnel,
  'flows.json': flows,
  'zones.json': zones,
  'flytipping.json': flytipping,
  'chain.json': chain,
  'leaderboard.json': leaderboard,
  'council-data.json': councilData,
  'exports.json': exportsFile,
  'operations.json': operations,
}

/** The ward boundaries of the showcase council: `boundaries/<council>/v1.geojson`. */
export const showcaseBoundary: WardBoundaries = makeWardBoundaries(council, COUNCIL_A_BOUNDARY_ORIGIN)
