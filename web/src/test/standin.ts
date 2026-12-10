// STAND-IN data of silo KD. Synthetic. Every name is invented.
//
// It has the shape of the showcase of silo KA. Only the fields of screens S2,
// S3, S4 and S18 have full numbers. The other keys are small but correct in
// type. It is TEST DATA: only tests import it. The app reads the published
// snapshot files through data/source.ts.
//
// The counts go through the helpers of contract 1.2: `protectTable` for the
// outcomes (with the not-captured residual C4 + C5 of each row) and
// `protectList` with a fixed total for each zone measure. So the stand-in
// follows the same suppression rule as the builder. The test
// data/guards.test.ts proves that no line gives away a suppressed figure.
import { cell, CONTRACT_VERSION, protectList, protectTable, SNAPSHOT_FILES, SUPPRESSION_K } from '@council/contracts'
import type { Cell, CountId, Operations, OutcomeRow, ZoneRow } from '@council/contracts'
import type { Showcase } from '../data/showcase'

const NC = cell.notCaptured()

/** A list of raw counts whose total another file publishes exactly. */
function column(raw: number[]): { cells: Cell[]; total: Cell } {
  const list = protectList(raw, { fixedTotal: true })
  return { cells: list.parts, total: list.total }
}

function at(cells: readonly Cell[], index: number): Cell {
  return cells[index] ?? cell.noFigure()
}

// --- Outcomes by item type. C4 and C5 are not captured yet in the resident app.
const CATEGORIES = ['Furniture', 'White goods', 'Small electricals', 'Mattresses', 'Other bulky']
const LISTED = [188, 74, 61, 38, 51]
// Columns C3, C6, C8 for each category.
const OUTCOMES = [
  [52, 84, 24],
  [11, 34, 9],
  [14, 23, 7],
  [4, 23, 0],
  [16, 24, 6],
]
const outcomeTable = protectTable(OUTCOMES, {
  residual: OUTCOMES.map((row, i) => (LISTED[i] ?? 0) - row.reduce((a, b) => a + b, 0)),
})

function outcomeRow(category: string, l: Cell, cells: readonly Cell[]): OutcomeRow {
  return { category, listed: l, outcomes: { C3: at(cells, 0), C4: NC, C5: NC, C6: at(cells, 1), C8: at(cells, 2) } }
}

const outcomeRows = CATEGORIES.map((category, i) => outcomeRow(category, at(outcomeTable.rowTotals, i), outcomeTable.cells[i] ?? []))
const outcomeTotal = outcomeRow('All categories', outcomeTable.grandTotal, outcomeTable.columnTotals)
const counts: Record<CountId, Cell> = {
  ...outcomeTotal.outcomes,
  C1: outcomeTotal.listed,
  C2: NC,
  C7: cell.value(203),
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
  // C3 is the p2p channel. C8 is b2c + b2b + recycling point (16 + 7 + 23 = 46).
  flows: {
    by_channel: [
      { channel: 'p2p', exchanges: cell.value(97) },
      { channel: 'b2c', exchanges: cell.value(16) },
      { channel: 'b2b', exchanges: cell.value(7) },
      { channel: 'recycling_point', exchanges: zoneRecycling.total },
    ],
    by_material: [],
    frequency: [],
    // Contract 1.4: no material rows, so no category group.
    category_groups: [],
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
}

/**
 * operations.json of the stand-in. Only role staff may read it, so it is not
 * part of the showcase. `serveSnapshot` answers 404 for it (the officer case)
 * unless a test serves it.
 */
export const standinOperations: Operations = {
  builder_run: {
    started_at: '2026-12-07T05:56:00Z',
    finished_at: '2026-12-07T06:00:00Z',
    events_read: 9412,
    events_rejected: 3,
    sum_rule_passed: true,
  },
  isolation_tests: ['ISO-01', 'ISO-02', 'ISO-03', 'ISO-04', 'ISO-05', 'ISO-06'].map((id) => ({ id, passed: id !== 'ISO-04' })),
}
