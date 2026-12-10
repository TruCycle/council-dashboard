/**
 * Contract v1 of the council dashboard.
 *
 * Every silo imports its types and constants from this file.
 * The contract is frozen. A change is a K0 pull request, and each silo is told.
 */

export const CONTRACT_VERSION = '1.1.0'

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
// Complementary suppression
// ---------------------------------------------------------------------------
//
// A line is a set of parts and the published total that they add up to: a
// table row, a table column, or the wards of one measure against a count that
// a different file publishes. If the total is exact and exactly one part is
// suppressed, a reader finds the hidden part by subtraction. Every silo that
// publishes or draws figures uses these two helpers. No silo writes its own.

export interface Line {
  /** Where the line is, for an error message. */
  name: string
  parts: Cell[]
  total: Cell
}

function isExact(c: Cell): boolean {
  return c.state === 'value' || c.state === 'zero'
}

/**
 * Returns the names of the lines that give away a suppressed part.
 * A line is unsafe when its total is exact, exactly one part is suppressed,
 * and every other part is exact.
 */
export function findRecoverableCells(lines: Line[]): string[] {
  const unsafe: string[] = []
  for (const line of lines) {
    if (!isExact(line.total)) continue
    const hidden = line.parts.filter((p) => p.state === 'suppressed').length
    const exact = line.parts.filter(isExact).length
    if (hidden === 1 && exact === line.parts.length - 1) unsafe.push(line.name)
  }
  return unsafe
}

export interface ProtectedTable {
  cells: Cell[][]
  rowTotals: Cell[]
  columnTotals: Cell[]
  grandTotal: Cell
}

/**
 * Makes the published cells of a table of raw counts.
 * Rule 1: a count from 1 to k - 1 is suppressed.
 * Rule 2: a row or column with an exact total never has exactly one
 * suppressed cell. The smallest other cell of that line is suppressed also.
 * Totals are made with rule 1 from the raw sums.
 */
export function protectTable(raw: number[][], k: number = SUPPRESSION_K): ProtectedTable {
  const width = raw[0]?.length ?? 0
  if (raw.some((row) => row.length !== width)) throw new RangeError('Rows have different lengths')
  const rowSums = raw.map((row) => row.reduce((a, b) => a + b, 0))
  const columnSums = Array.from({ length: width }, (_, c) => raw.reduce((a, row) => a + (row[c] ?? 0), 0))
  const rowTotals = rowSums.map((n) => cellFromCount(n, k))
  const columnTotals = columnSums.map((n) => cellFromCount(n, k))
  const hidden = raw.map((row) => row.map((n) => cellFromCount(n, k).state === 'suppressed'))

  const hideSmallest = (cells: { r: number; c: number }[]): boolean => {
    const open = cells.filter(({ r, c }) => !hidden[r]![c])
    if (open.length === 0) return false
    const pick = open.reduce((best, cur) => (raw[cur.r]![cur.c]! < raw[best.r]![best.c]! ? cur : best))
    hidden[pick.r]![pick.c] = true
    return true
  }

  for (let changed = true; changed; ) {
    changed = false
    raw.forEach((row, r) => {
      const cells = row.map((_, c) => ({ r, c }))
      const count = cells.filter(({ c }) => hidden[r]![c]).length
      if (count === 1 && isExact(rowTotals[r]!) && hideSmallest(cells)) changed = true
    })
    for (let c = 0; c < width; c++) {
      const cells = raw.map((_, r) => ({ r, c }))
      const count = cells.filter(({ r }) => hidden[r]![c]).length
      if (count === 1 && isExact(columnTotals[c]!) && hideSmallest(cells)) changed = true
    }
  }

  return {
    cells: raw.map((row, r) => row.map((n, c) => (hidden[r]![c] ? cell.suppressed() : cellFromCount(n, k)))),
    rowTotals,
    columnTotals,
    grandTotal: cellFromCount(rowSums.reduce((a, b) => a + b, 0), k),
  }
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

export interface CouncilData {
  uploads: UploadRecord[]
  /** Side by side. A TruCycle count and a council figure are never added. */
  comparisons: { label: string; trucycle: Cell; council: CouncilFigure | null }[]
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
