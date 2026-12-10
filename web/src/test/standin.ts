// STAND-IN data of silo KD. Synthetic. Every name is invented.
//
// It has the shape of the showcase of silo KA. Only the fields of screens S2,
// S3, S4 and S18 have full numbers. The other keys are small but correct in
// type. It is TEST DATA: only tests import it. The app reads the published
// snapshot files through data/source.ts.
//
// Every column of counts goes through `protectTable` of the contract, so the
// stand-in follows the same suppression rule as the builder. The test
// data/guards.test.ts proves that no line gives away a suppressed figure.
import { cell, CONTRACT_VERSION, protectTable, SNAPSHOT_FILES, SUPPRESSION_K } from '@council/contracts'
import type { Cell, CountId, OutcomeRow, ZoneRow } from '@council/contracts'
import type { Showcase } from '../data/showcase'

const NC = cell.notCaptured()

/** One column of raw counts and its total, as published cells. */
function column(raw: number[]): { cells: Cell[]; total: Cell } {
  const table = protectTable(raw.map((n) => [n]))
  return { cells: table.cells.map((row) => row[0] ?? cell.noFigure()), total: table.grandTotal }
}

function at(cells: Cell[], index: number): Cell {
  return cells[index] ?? cell.noFigure()
}

// --- Outcomes by item type. C4 and C5 are not captured yet in the resident app.
const CATEGORIES = ['Furniture', 'White goods', 'Small electricals', 'Mattresses', 'Other bulky']
const listed = column([188, 74, 61, 38, 51])
const c3 = column([52, 11, 14, 4, 16])
const c8 = column([24, 9, 7, 0, 6])
const c6 = column([84, 34, 23, 23, 24])

function outcomeRow(category: string, l: Cell, handed: Cell, partner: Cell, open: Cell): OutcomeRow {
  return { category, listed: l, outcomes: { C3: handed, C4: NC, C5: NC, C6: open, C8: partner } }
}

const outcomeRows = CATEGORIES.map((category, i) =>
  outcomeRow(category, at(listed.cells, i), at(c3.cells, i), at(c8.cells, i), at(c6.cells, i)),
)
const outcomeTotal = outcomeRow('All categories', listed.total, c3.total, c8.total, c6.total)

const counts: Record<CountId, Cell> = {
  C1: listed.total,
  C2: NC,
  C3: c3.total,
  C4: NC,
  C5: NC,
  C6: c6.total,
  C7: cell.value(203),
  C8: c8.total,
}

// --- Zones. The last number of each column is "Area not known".
const ZONE_NAMES = [
  'Amber Fold',
  'Birchen Row',
  'Copper Lea',
  'Dovetail Mead',
  'Elmer Rise',
  'Fennel Cross',
  'Gorsey Nook',
  'Hazel Wick',
]
const zoneListed = column([78, 64, 58, 52, 47, 41, 36, 27, 9])
const zoneHanded = column([31, 24, 22, 18, 16, 14, 11, 4, 3])
const zoneReports = column([9, 7, 6, 4, 3, 2, 0, 0, 0])
const zoneRecycling = column([6, 5, 5, 0, 0, 7, 0, 0, 0])

function measures(i: number): ZoneRow['measures'] {
  return {
    listed: at(zoneListed.cells, i),
    handed_over: at(zoneHanded.cells, i),
    flytipping_reports: at(zoneReports.cells, i),
    recycling_point_use: at(zoneRecycling.cells, i),
  }
}

const zones: ZoneRow[] = ZONE_NAMES.map((name, i) => ({
  zone_code: `a-w${String(i + 1).padStart(2, '0')}`,
  name,
  measures: measures(i),
}))

export const standin: Showcase = {
  manifest: {
    contract_version: CONTRACT_VERSION,
    council: { id: 'council-a', name: 'Sample Borough Council' },
    snapshot_id: '2026-11-30-r1',
    week_start: '2026-11-30',
    cutoff_at: '2026-12-07T00:00:00Z',
    published_at: '2026-12-07T06:00:00Z',
    next_snapshot_at: '2026-12-14T06:00:00Z',
    method_version: 'v1',
    boundary_version: '2026-11',
    suppression_k: SUPPRESSION_K,
    synthetic: true,
    revision: 1,
    files: [...SNAPSHOT_FILES],
  },
  overview: {
    counts,
    previous_week: {
      C1: cell.value(389),
      C2: NC,
      C3: cell.value(150),
      C4: NC,
      C5: NC,
      C6: cell.value(96),
      C7: cell.value(241),
      C8: cell.value(64),
    },
    rates: {
      pass: { numerator: NC, denominator: counts.C1, percent: null },
      peer_handover: { numerator: counts.C3, denominator: counts.C1, percent: 24 },
      overall_handover: { numerator: zoneHanded.total, denominator: counts.C1, percent: 35 },
    },
  },
  outcomes: { rows: outcomeRows, total: outcomeTotal },
  funnel: {
    stages: [
      { count_id: 'C1', cell: counts.C1 },
      { count_id: 'C2', cell: counts.C2 },
      { count_id: 'C7', cell: counts.C7 },
      { count_id: 'C3', cell: counts.C3 },
      { count_id: 'C8', cell: counts.C8 },
    ],
  },
  flows: {
    by_channel: [
      { channel: 'p2p', exchanges: cell.value(97) },
      { channel: 'b2c', exchanges: cell.value(34) },
      { channel: 'b2b', exchanges: cell.value(12) },
      { channel: 'recycling_point', exchanges: zoneRecycling.total },
    ],
    by_material: [],
    frequency: [],
  },
  zones: {
    layer: 'ward',
    boundary_version: '2026-11',
    zones,
    unknown_area: measures(ZONE_NAMES.length),
  },
  flytipping: {
    reports_by_zone: zones.map((z) => ({ zone_code: z.zone_code, name: z.name, reports: z.measures.flytipping_reports })),
    trend: [
      { week_start: '2026-11-23', reports: cell.value(27) },
      { week_start: '2026-11-30', reports: zoneReports.total },
    ],
    clearance: [
      { label: 'Incidents cleared', value: 19, unit: 'incidents', source: 'council_upload', upload_id: 'upload-0001', version: 1 },
    ],
  },
  chain: { stages: [], patterns: [] },
  leaderboard: {
    council_position: null,
    zones: [],
    partners: [],
    accounts: { enabled: false, rows: null },
  },
  councilData: { uploads: [], comparisons: [] },
  exports: { history: [] },
  operations: {
    builder_run: {
      started_at: '2026-12-07T05:56:00Z',
      finished_at: '2026-12-07T06:00:00Z',
      events_read: 9412,
      events_rejected: 0,
      sum_rule_passed: true,
    },
    isolation_tests: [],
  },
}
