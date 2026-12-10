// STAND-IN data of silo KD. Synthetic. Every name is invented.
//
// It has the shape of `showcase` of @council/fixtures (silo KA). Only the
// fields of screens S2, S3, S4 and S18 have full numbers. The other keys are
// small but correct in type. Remove this file when source.ts reads the
// fixtures.
import { cell, CONTRACT_VERSION, SNAPSHOT_FILES, SUPPRESSION_K } from '@council/contracts'
import type { Cell, OutcomeRow } from '@council/contracts'
import type { Showcase } from './showcase'

const v = cell.value
const NC = cell.notCaptured()
const SUP = cell.suppressed()

/** C4 and C5 are not captured yet in the resident app. */
function row(category: string, listed: number, c3: Cell, c8: Cell, c6: Cell): OutcomeRow {
  return { category, listed: v(listed), outcomes: { C3: c3, C4: NC, C5: NC, C6: c6, C8: c8 } }
}

export const standin: Showcase = {
  manifest: {
    contract_version: CONTRACT_VERSION,
    council: { id: 'sample-borough', name: 'Sample Borough Council' },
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
    counts: { C1: v(412), C2: NC, C3: v(97), C4: NC, C5: NC, C6: v(188), C7: v(203), C8: v(46) },
    previous_week: { C1: v(389), C2: NC, C3: v(150), C4: NC, C5: NC, C6: v(96), C7: v(241), C8: v(64) },
    rates: {
      pass: { numerator: NC, denominator: v(412), percent: null },
      peer_handover: { numerator: v(97), denominator: v(412), percent: 24 },
      overall_handover: { numerator: v(143), denominator: v(412), percent: 35 },
    },
  },
  outcomes: {
    // Column C3 has two suppressed cells, so that subtraction from the total
    // cannot reveal the small one.
    rows: [
      row('Furniture', 188, v(52), v(24), v(84)),
      row('White goods', 74, v(11), v(9), v(34)),
      row('Small electricals', 61, v(14), v(7), v(23)),
      row('Mattresses', 38, SUP, cell.zero(), v(23)),
      row('Other bulky', 51, SUP, v(6), v(24)),
    ],
    total: row('All categories', 412, v(97), v(46), v(188)),
  },
  funnel: {
    stages: [
      { count_id: 'C1', cell: v(412) },
      { count_id: 'C2', cell: NC },
      { count_id: 'C7', cell: v(203) },
      { count_id: 'C3', cell: v(97) },
      { count_id: 'C8', cell: v(46) },
    ],
  },
  flows: {
    by_channel: [
      { channel: 'p2p', exchanges: v(97) },
      { channel: 'b2c', exchanges: v(34) },
      { channel: 'b2b', exchanges: v(12) },
      { channel: 'recycling_point', exchanges: v(23) },
    ],
    by_material: [],
    frequency: [{ week_start: '2026-11-30', exchanges: v(166) }],
  },
  zones: {
    layer: 'ward',
    boundary_version: '2026-11',
    zones: [
      { zone_code: 'zone-north', name: 'North', measures: { listed: v(138), handed_over: v(41), flytipping_reports: v(11), recycling_point_use: v(9) } },
      { zone_code: 'zone-central', name: 'Central', measures: { listed: v(121), handed_over: v(33), flytipping_reports: v(9), recycling_point_use: v(8) } },
      { zone_code: 'zone-south', name: 'South', measures: { listed: v(96), handed_over: v(23), flytipping_reports: v(7), recycling_point_use: v(6) } },
      { zone_code: 'zone-riverside', name: 'Riverside', measures: { listed: v(57), handed_over: SUP, flytipping_reports: SUP, recycling_point_use: cell.zero() } },
    ],
    unknown_area: { listed: cell.zero(), handed_over: cell.zero(), flytipping_reports: cell.zero(), recycling_point_use: cell.zero() },
  },
  flytipping: {
    reports_by_zone: [
      { zone_code: 'zone-north', name: 'North', reports: v(11) },
      { zone_code: 'zone-central', name: 'Central', reports: v(9) },
      { zone_code: 'zone-south', name: 'South', reports: v(7) },
      { zone_code: 'zone-riverside', name: 'Riverside', reports: SUP },
    ],
    trend: [
      { week_start: '2026-11-23', reports: v(27) },
      { week_start: '2026-11-30', reports: v(31) },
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
