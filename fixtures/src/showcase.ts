/**
 * The showcase: one ready-made snapshot of council-a, for the sample screens.
 * Every value is synthetic. It is written by hand from the sample screens of
 * the PRD. It is not made from `generateEvents`.
 *
 * Where the screens and contract v1 differ, the contract wins:
 * - A drop at a recycling point is a handover by a drop-off route, so it is in
 *   C8. The screens draw "Partner route 46" and "Recycling point 23": C8 is 69.
 * - The 58 items that the screens call "Outcome not captured" are the raw C5.
 *   The published C4 and C5 cells are `not_captured`.
 * - Every count below SUPPRESSION_K is suppressed, also where a screen draws it.
 * - A suppressed cell in the outcomes table has a second suppressed cell in its
 *   row and in its column, so that no total gives it away by subtraction.
 * - The accounts board is off (owner decision D-35). `showcaseAccountsBoard` is
 *   a separate synthetic board for the flag of silo KE.
 */
import {
  cell,
  cellFromCount,
  CONTRACT_VERSION,
  EXCHANGE_CHANNELS,
  SNAPSHOT_FILES,
  snapshotId,
  SUPPRESSION_K,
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
  type SnapshotFile,
  type UploadRecord,
  type ZoneMeasure,
  type Zones,
} from '@council/contracts'
import { BOUNDARY_VERSION } from './boundaries'
import { councilById } from './councils'

const council = councilById('council-a')
const WEEK = '2026-11-30'
const WEEKS = ['2026-11-09', '2026-11-16', '2026-11-23', WEEK] as const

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
// Raw counts, before suppression
// ---------------------------------------------------------------------------

type CohortCounts = Record<'C1' | OutcomeCountId, number>

const byCategory: { category: string; counts: CohortCounts }[] = [
  { category: 'Furniture', counts: { C1: 188, C3: 52, C4: 0, C5: 27, C6: 79, C8: 30 } },
  { category: 'White goods', counts: { C1: 74, C3: 11, C4: 0, C5: 12, C6: 34, C8: 17 } },
  { category: 'Small electricals', counts: { C1: 61, C3: 14, C4: 0, C5: 8, C6: 23, C8: 16 } },
  { category: 'Mattresses', counts: { C1: 38, C3: 4, C4: 0, C5: 6, C6: 28, C8: 0 } },
  { category: 'Other bulky', counts: { C1: 51, C3: 16, C4: 0, C5: 5, C6: 24, C8: 6 } },
]

/**
 * The raw counts behind the showcase. The sum rule holds on them.
 * C2 has no raw count: the resident app does not record the check yet.
 */
export const showcaseRaw: {
  counts: CohortCounts & { C7: number }
  by_category: { category: string; counts: CohortCounts }[]
} = {
  counts: { C1: 412, C3: 97, C4: 0, C5: 58, C6: 188, C7: 203, C8: 69 },
  by_category: byCategory,
}

/** The outcomes that the resident app does not record yet. */
const NOT_CAPTURED: readonly CountId[] = ['C2', 'C4', 'C5']

function published(id: CountId, raw: number): Cell {
  return NOT_CAPTURED.includes(id) ? cell.notCaptured() : cellFromCount(raw)
}

function rate(numerator: Cell, denominator: Cell): Rate {
  const percent =
    numerator.state === 'value' && denominator.state === 'value'
      ? Math.round((numerator.value / denominator.value) * 100)
      : numerator.state === 'zero' && denominator.state === 'value'
        ? 0
        : null
  return { numerator, denominator, percent }
}

// ---------------------------------------------------------------------------
// Overview, outcomes, funnel
// ---------------------------------------------------------------------------

const raw = showcaseRaw.counts
const counts: Record<CountId, Cell> = {
  C1: published('C1', raw.C1),
  C2: cell.notCaptured(),
  C3: published('C3', raw.C3),
  C4: published('C4', raw.C4),
  C5: published('C5', raw.C5),
  C6: published('C6', raw.C6),
  C7: published('C7', raw.C7),
  C8: published('C8', raw.C8),
}

const overview: Overview = {
  counts,
  previous_week: {
    C1: cell.value(389),
    C2: cell.notCaptured(),
    C3: cell.value(131),
    C4: cell.notCaptured(),
    C5: cell.notCaptured(),
    C6: cell.value(96),
    C7: cell.value(241),
    C8: cell.value(83),
  },
  rates: {
    pass: rate(counts.C2, counts.C1),
    peer_handover: rate(counts.C3, counts.C1),
    overall_handover: rate(cellFromCount(raw.C3 + raw.C8), counts.C1),
  },
}

/**
 * Complementary suppression. Mattresses C3 is 4, so it is suppressed. These
 * three cells are hidden with it: each row and each column of the table then
 * has no suppressed cell, or two. A total gives only the sum of the two.
 */
const HIDDEN_TO_PROTECT: Record<string, readonly OutcomeCountId[]> = {
  Mattresses: ['C8'],
  'Other bulky': ['C3', 'C8'],
}

function outcomeRow(category: string, c: CohortCounts): OutcomeRow {
  const hidden = HIDDEN_TO_PROTECT[category] ?? []
  const outcome = (id: OutcomeCountId): Cell => (hidden.includes(id) ? cell.suppressed() : published(id, c[id]))
  return {
    category,
    listed: cellFromCount(c.C1),
    outcomes: { C3: outcome('C3'), C4: outcome('C4'), C5: outcome('C5'), C6: outcome('C6'), C8: outcome('C8') },
  }
}

const outcomes: Outcomes = {
  rows: byCategory.map((row) => outcomeRow(row.category, row.counts)),
  total: outcomeRow('All categories', raw),
}

const funnel: Funnel = {
  stages: (['C1', 'C2', 'C7', 'C3', 'C8'] as const).map((id) => ({ count_id: id, cell: counts[id] })),
}

// ---------------------------------------------------------------------------
// Exchange flows
// ---------------------------------------------------------------------------

/** Recorded exchanges: p2p, b2c, b2b, recycling point. */
const flowsRaw: Record<MaterialType, readonly [number, number, number, number]> = {
  furniture: [14, 6, 2, 0],
  electricals: [14, 5, 0, 9],
  textiles: [9, 1, 0, 2],
  wood: [38, 12, 5, 2],
  metal: [11, 7, 4, 8],
  plastics: [0, 0, 0, 0],
  mixed: [11, 3, 1, 2],
  other: [0, 0, 0, 0],
}

function materialRow(material: MaterialType): Flows['by_material'][number] {
  const parts = flowsRaw[material].map((n) => cellFromCount(n))
  const by_channel = Object.fromEntries(EXCHANGE_CHANNELS.map((ch, i) => [ch, parts[i]])) as Record<
    ExchangeChannel,
    Cell
  >
  const visible = parts.reduce((sum, c) => sum + (c.state === 'value' ? c.value : 0), 0)
  const total = parts.some((c) => c.state === 'suppressed') ? cell.partialTotal(visible) : cellFromCount(visible)
  return { material, by_channel, total }
}

const flows: Flows = {
  by_channel: EXCHANGE_CHANNELS.map((channel, i) => ({
    channel,
    exchanges: cellFromCount(Object.values(flowsRaw).reduce((sum, row) => sum + (row[i] ?? 0), 0)),
  })),
  by_material: (Object.keys(flowsRaw) as MaterialType[]).map(materialRow),
  // Oldest first.
  frequency: [233, 239, 214, 166].map((n, i) => ({ week_start: WEEKS[i] as string, exchanges: cellFromCount(n) })),
}

// ---------------------------------------------------------------------------
// Zones, fly-tipping
// ---------------------------------------------------------------------------

/** One number for each of the 12 wards, in ward order, then "area not known". */
const zonesRaw: Record<ZoneMeasure, { wards: readonly number[]; unknown: number }> = {
  listed: { wards: [58, 41, 73, 29, 44, 17, 52, 26, 39, 3, 19, 14], unknown: 9 },
  handed_over: { wards: [21, 14, 27, 9, 15, 2, 18, 8, 13, 1, 6, 3], unknown: 2 },
  flytipping_reports: { wards: [5, 3, 6, 0, 2, 0, 5, 1, 4, 0, 3, 0], unknown: 2 },
  recycling_point_use: { wards: [5, 0, 3, 0, 6, 0, 7, 0, 2, 0, 0, 0], unknown: 0 },
}

function zoneMeasures(pick: (m: ZoneMeasure) => number): Record<ZoneMeasure, Cell> {
  return {
    listed: cellFromCount(pick('listed')),
    handed_over: cellFromCount(pick('handed_over')),
    flytipping_reports: cellFromCount(pick('flytipping_reports')),
    recycling_point_use: cellFromCount(pick('recycling_point_use')),
  }
}

const zones: Zones = {
  layer: 'ward',
  boundary_version: BOUNDARY_VERSION,
  zones: council.zones.map((zone, i) => ({
    zone_code: zone.zone_code,
    name: zone.name,
    measures: zoneMeasures((m) => zonesRaw[m].wards[i] ?? 0),
  })),
  unknown_area: zoneMeasures((m) => zonesRaw[m].unknown),
}

const UPLOAD = {
  reuseShopQ3: 'upl-a-0001',
  bulkyOctV1: 'upl-a-0002',
  bulkyOctV2: 'upl-a-0003',
  reuseShopNov: 'upl-a-0004',
  bulkyNov: 'upl-a-0005',
  flytippingWeek: 'upl-a-0006',
} as const

function figure(label: string, value: number, unit: string, upload_id: string, version = 1): CouncilFigure {
  return { label, value, unit, source: 'council_upload', upload_id, version }
}

const flytipping: FlyTipping = {
  reports_by_zone: zones.zones.map((z) => ({
    zone_code: z.zone_code,
    name: z.name,
    reports: z.measures.flytipping_reports,
  })),
  // Oldest first.
  trend: [27, 34, 29, 31].map((n, i) => ({ week_start: WEEKS[i] as string, reports: cellFromCount(n) })),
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
    { id: 'offered', label: 'Offered for reuse', cell: counts.C1, source: 'trucycle' },
    {
      id: 'reused_or_recycled',
      label: 'Reused or recycled via the app',
      cell: cellFromCount(raw.C3 + raw.C8),
      source: 'trucycle',
    },
    { id: 'bulky_collections', label: 'Bulky collections booked', cell: cell.value(540), source: 'council_upload' },
    { id: 'flytipping_reports', label: 'Fly-tipping reports', cell: cell.value(31), source: 'trucycle' },
  ],
  // Counts of the 412 listed items.
  patterns: [
    { id: 'weekend_listings', label: 'Listings made at the weekend', cell: cell.value(169) },
    { id: 'matched_48h', label: 'Items matched in 48 hours', cell: cell.value(128) },
    { id: 'month_end_listings', label: 'Listings near the end of a month', cell: cell.value(111) },
    { id: 'bulky_room_estates', label: 'Listings from estates with a bulky room', cell: cell.notCaptured() },
  ],
}

const zoneRanks: RankRow[] = zones.zones
  .map((zone) => {
    const { listed, handed_over } = zone.measures
    const handover_rate =
      listed.state === 'value' && handed_over.state === 'value'
        ? cell.value(Math.round((handed_over.value / listed.value) * 100))
        : cell.suppressed()
    return { label: zone.name, measures: { listed, handed_over, handover_rate } }
  })
  .sort((a, b) => {
    const value = (c: Cell): number => (c.state === 'value' ? c.value : -1)
    return (
      value(b.measures.handover_rate) - value(a.measures.handover_rate) ||
      value(b.measures.listed) - value(a.measures.listed)
    )
  })
  .map((row, i) => ({ rank: i + 1, ...row }))

const partnerHandovers = [34, 27, 12, 9]

const leaderboard: Leaderboard = {
  council_position: { position: 7, of: 12, quartile: 3 },
  zones: zoneRanks,
  partners: council.partners.map((partner, i) => ({
    rank: i + 1,
    label: partner.label,
    measures: {
      listed: cell.noFigure(),
      handed_over: cellFromCount(partnerHandovers[i] ?? 0),
      handover_rate: cell.noFigure(),
    },
  })),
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

const UPLOADER = 'accredited uploader'
const LEAD = 'council lead'

/** Newest first. */
const uploads: UploadRecord[] = [
  {
    upload_id: UPLOAD.flytippingWeek,
    dataset: 'flytipping_clearance',
    period_start: '2026-11-29',
    period_end: '2026-12-05',
    source_system: 'Street cleansing log',
    reported_to: 'None',
    uploaded_by_role: UPLOADER,
    uploaded_at: '2026-12-05T10:15:00Z',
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
    reported_to: 'WasteDataFlow',
    uploaded_by_role: UPLOADER,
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
    reported_to: 'WasteDataFlow',
    uploaded_by_role: LEAD,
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
    reported_to: 'WasteDataFlow',
    uploaded_by_role: UPLOADER,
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
    reported_to: 'WasteDataFlow',
    uploaded_by_role: LEAD,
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
    reported_to: 'WasteDataFlow',
    uploaded_by_role: LEAD,
    uploaded_at: '2026-10-20T13:10:00Z',
    version: 1,
    status: 'rejected',
    row_count: 6,
  },
]

const councilData: CouncilData = {
  uploads,
  // November 2026. Two sources, two columns. No combined total.
  comparisons: [
    { label: 'Bulky items listed for reuse', trucycle: cell.value(1574), council: null },
    {
      label: 'Bulky waste collections booked',
      trucycle: cell.noFigure(),
      council: figure('Bulky waste collections booked', 2310, 'bookings', UPLOAD.bulkyNov),
    },
    { label: 'Items handed over (all routes)', trucycle: cell.value(706), council: null },
    {
      label: 'Reuse shop throughput',
      trucycle: cell.noFigure(),
      council: figure('Reuse shop throughput', 18.4, 'tonnes', UPLOAD.reuseShopNov),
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
      by_role: 'officer',
    },
    {
      exported_at: '2026-11-30T09:12:00Z',
      snapshot_id: snapshotId('2026-11-23', 1),
      file: 'sample-borough_outcomes_2026-W48_v1.csv',
      by_role: 'officer',
    },
    {
      exported_at: '2026-11-24T11:05:00Z',
      snapshot_id: snapshotId('2026-11-16', 2),
      file: 'sample-borough_flows_2026-W47_v2.csv',
      by_role: 'officer',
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
