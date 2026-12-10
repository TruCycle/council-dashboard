// The run-time guard of a snapshot. The web app trusts no file before this
// check passes. A bad file is an error for the user ("The data did not
// load"), never a zero and never a guess.
import { CELL_STATES, CONTRACT_VERSION, COUNT_IDS, isIsoDate, SNAPSHOT_FILES, SUPPRESSION_K, UPLOAD_DATASETS } from '@council/contracts'
import type { SnapshotFile } from '@council/contracts'
import type { Showcase } from './showcase'

export class SnapshotError extends Error {
  override name = 'SnapshotError'
}

/** The same pattern as the safe id of the contract. */
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

/** Which key of the showcase each snapshot file fills. */
export const SNAPSHOT_KEYS: Record<SnapshotFile, keyof Showcase> = {
  'manifest.json': 'manifest',
  'overview.json': 'overview',
  'outcomes.json': 'outcomes',
  'funnel.json': 'funnel',
  'flows.json': 'flows',
  'zones.json': 'zones',
  'flytipping.json': 'flytipping',
  'chain.json': 'chain',
  'leaderboard.json': 'leaderboard',
  'council-data.json': 'councilData',
  'exports.json': 'exports',
  'operations.json': 'operations',
}

type Json = Record<string, unknown>

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function assertSafeSnapshotId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !SAFE_ID.test(id)) throw new SnapshotError('Bad snapshot id in the index')
}

/**
 * The keys that a cell of each state has. A cell with any other key is bad.
 * Contract 1.2.0 added no cell state and no cell key (`partIds` and
 * `totalId` are keys of an audit `Line`, never of a published cell).
 */
const CELL_KEYS: Record<string, readonly string[]> = {
  value: ['state', 'value'],
  partial_total: ['at_least', 'state'],
}

/**
 * Checks one cell against the threshold `k` of the manifest:
 * - "value" is a whole number of k or more (0 is the state "zero", and 1 to
 *   k - 1 is "suppressed");
 * - "partial_total" is at least k;
 * - a cell has no key that its state does not have, so a hidden figure
 *   cannot travel in a suppressed cell.
 */
function assertCell(file: string, where: string, value: unknown, k: number): void {
  if (!isObject(value)) throw new SnapshotError(`${file}: ${where} is not a cell`)
  const { state } = value
  if (typeof state !== 'string' || !(CELL_STATES as readonly string[]).includes(state)) {
    throw new SnapshotError(`${file}: ${where} has an unknown cell state`)
  }
  const keys = Object.keys(value).sort()
  const allowed = CELL_KEYS[state] ?? ['state']
  if (keys.length !== allowed.length || keys.some((key, i) => key !== allowed[i])) {
    throw new SnapshotError(`${file}: ${where} has a key that the state ${state} does not have`)
  }
  if (state === 'value' && !(isCount(value.value) && value.value >= k)) {
    throw new SnapshotError(`${file}: ${where} has a bad value (a value is a whole number of ${k} or more)`)
  }
  if (state === 'partial_total' && !(isCount(value.at_least) && value.at_least >= k)) {
    throw new SnapshotError(`${file}: ${where} has a bad partial total (at_least is a whole number of ${k} or more)`)
  }
}

/** Checks every object that has a `state`, at any depth. In contract v1 only a cell has that key. */
function assertCellsDeep(file: string, where: string, value: unknown, k: number): void {
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertCellsDeep(file, `${where}[${i}]`, item, k))
  } else if (isObject(value)) {
    if ('state' in value) assertCell(file, where, value, k)
    else for (const [key, item] of Object.entries(value)) assertCellsDeep(file, `${where}.${key}`, item, k)
  }
}

function need(file: string, ok: boolean, what: string): void {
  if (!ok) throw new SnapshotError(`${file}: ${what}`)
}

function cells(file: string, where: string, record: unknown, keys: readonly string[], k: number): void {
  need(file, isObject(record), `${where} is missing`)
  for (const key of keys) assertCell(file, `${where}.${key}`, (record as Json)[key], k)
}

const UPLOAD_STATUSES = ['in_quarantine', 'accepted', 'rejected', 'replaced']
const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function isUtcTime(value: unknown): boolean {
  return typeof value === 'string' && UTC_TIME.test(value) && !Number.isNaN(Date.parse(value))
}

function isVersion(value: unknown): boolean {
  return isCount(value) && value >= 1
}

/**
 * council-data.json (screen S9). Each upload has its provenance. Each council
 * figure is a plain figure of a council upload (never a cell, never TruCycle)
 * and names an upload of the list, at the same version. The TruCycle side is
 * a cell (assertCell).
 */
function assertCouncilData(data: Json, k: number): void {
  const file = 'council-data.json'
  need(file, Array.isArray(data.uploads) && Array.isArray(data.comparisons), 'uploads or comparisons are missing')
  const versions = new Map<string, Set<number>>()
  for (const upload of data.uploads as unknown[]) {
    need(file, isObject(upload), 'an upload is not an object')
    const u = upload as Json
    need(file, typeof u.upload_id === 'string' && SAFE_ID.test(u.upload_id), 'an upload has a bad id')
    need(file, (UPLOAD_DATASETS as readonly unknown[]).includes(u.dataset), 'an upload has an unknown dataset')
    need(file, typeof u.period_start === 'string' && isIsoDate(u.period_start), 'an upload has a bad period_start')
    need(file, typeof u.period_end === 'string' && isIsoDate(u.period_end), 'an upload has a bad period_end')
    for (const key of ['source_system', 'reported_to', 'uploaded_by_role']) need(file, isText(u[key]), `an upload has no ${key}`)
    need(file, isUtcTime(u.uploaded_at), 'an upload has a bad uploaded_at')
    need(file, isVersion(u.version), 'an upload has a bad version')
    need(file, UPLOAD_STATUSES.includes(u.status as string), 'an upload has an unknown status')
    need(file, isCount(u.row_count), 'an upload has a bad row_count')
    const id = u.upload_id as string
    versions.set(id, (versions.get(id) ?? new Set()).add(u.version as number))
  }
  for (const comparison of data.comparisons as unknown[]) {
    need(file, isObject(comparison) && isText(comparison.label), 'a comparison has no label')
    const c = comparison as Json
    assertCell(file, 'comparison trucycle', c.trucycle, k)
    if (c.council === null) continue
    need(file, isObject(c.council), 'a council figure is not an object')
    const f = c.council as Json
    const keys = Object.keys(f).sort().join(',')
    need(file, keys === 'label,source,unit,upload_id,value,version', 'a council figure has a key that a council figure does not have')
    need(file, f.source === 'council_upload', 'a council figure is not from a council upload')
    need(file, isText(f.label) && isText(f.unit), 'a council figure has no label or unit')
    need(file, typeof f.value === 'number' && Number.isFinite(f.value) && f.value >= 0, 'a council figure is not a number of 0 or more')
    need(file, isVersion(f.version), 'a council figure has a bad version')
    need(
      file,
      typeof f.upload_id === 'string' && (versions.get(f.upload_id)?.has(f.version as number) ?? false),
      'a council figure names an upload that is not in the list',
    )
  }
}

/** exports.json (screen S10): the list of earlier exports. */
function assertExports(data: Json): void {
  const file = 'exports.json'
  need(file, Array.isArray(data.history), 'history is missing')
  for (const entry of data.history as unknown[]) {
    need(file, isObject(entry), 'an export is not an object')
    const e = entry as Json
    need(file, isUtcTime(e.exported_at), 'an export has a bad exported_at')
    need(file, typeof e.snapshot_id === 'string' && SAFE_ID.test(e.snapshot_id), 'an export has a bad snapshot id')
    need(file, isText(e.file) && isText(e.by_role), 'an export has no file or role')
  }
}

/**
 * Checks the files of one snapshot and returns them as a showcase.
 * - Each file is an object.
 * - The manifest is of the snapshot that the index names, of the same major
 *   contract version as this build (CONTRACT_VERSION of the contract, now
 *   1.2.0: so 1.1.x and 1.2.x files pass, 2.x files fail), and synthetic
 *   (until Gate B). A 1.1 file is still checked by the screen guard of
 *   contract 1.2 (data/guards.ts) before a screen shows it.
 * - The manifest gives the threshold k: a whole number of SUPPRESSION_K or more.
 * - Each cell has a state of the contract. A state that this build does not
 *   know is an error: it is not shown as a number. A value or a partial total
 *   below k, or a value of 0, is an error (see assertCell).
 * - The parts that the screens read are there.
 * - council-data.json and exports.json have the shape of the contract (silo
 *   KF): see assertCouncilData and assertExports.
 */
export function assertSnapshot(snapshotId: string, files: Record<SnapshotFile, unknown>): Showcase {
  for (const file of SNAPSHOT_FILES) need(file, isObject(files[file]), 'the file is not an object')

  const manifest = files['manifest.json'] as Json
  const rawK = manifest.suppression_k
  need(
    'manifest.json',
    typeof rawK === 'number' && Number.isSafeInteger(rawK) && rawK >= SUPPRESSION_K,
    `suppression_k must be a whole number of ${SUPPRESSION_K} or more`,
  )
  const k = rawK as number
  for (const file of SNAPSHOT_FILES) assertCellsDeep(file, file.replace('.json', ''), files[file], k)
  const version = typeof manifest.contract_version === 'string' ? manifest.contract_version : ''
  const major = /^(\d+)\.\d+\.\d+$/.exec(version)?.[1]
  need('manifest.json', major !== undefined && major === CONTRACT_VERSION.split('.')[0], `contract version ${version || 'missing'} is not version ${CONTRACT_VERSION.split('.')[0]}`)
  need('manifest.json', manifest.synthetic === true, 'the snapshot is not marked synthetic')
  need('manifest.json', manifest.snapshot_id === snapshotId, 'the manifest is of another snapshot than the index names')
  need('manifest.json', isObject(manifest.council) && typeof manifest.council.name === 'string', 'the council name is missing')
  for (const key of ['week_start', 'published_at', 'next_snapshot_at', 'method_version', 'boundary_version']) {
    need('manifest.json', typeof manifest[key] === 'string', `${key} is missing`)
  }
  need('manifest.json', typeof manifest.revision === 'number', 'revision is missing')

  const overview = files['overview.json'] as Json
  cells('overview.json', 'counts', overview.counts, COUNT_IDS, k)
  if (overview.previous_week !== null) cells('overview.json', 'previous_week', overview.previous_week, COUNT_IDS, k)
  need('overview.json', isObject(overview.rates) && isObject(overview.rates.peer_handover), 'rates are missing')

  const outcomes = files['outcomes.json'] as Json
  need('outcomes.json', Array.isArray(outcomes.rows) && isObject(outcomes.total), 'rows or total are missing')
  for (const row of [...(outcomes.rows as unknown[]), outcomes.total]) {
    need('outcomes.json', isObject(row) && typeof row.category === 'string', 'a row has no category')
    assertCell('outcomes.json', 'listed', (row as Json).listed, k)
    cells('outcomes.json', 'outcomes', (row as Json).outcomes, ['C3', 'C4', 'C5', 'C6', 'C8'], k)
  }

  const funnel = files['funnel.json'] as Json
  need('funnel.json', Array.isArray(funnel.stages), 'stages are missing')
  for (const stage of funnel.stages as unknown[]) {
    need('funnel.json', isObject(stage) && (COUNT_IDS as readonly unknown[]).includes(stage.count_id), 'a stage has no count id')
    assertCell('funnel.json', 'stage', (stage as Json).cell, k)
  }

  const zones = files['zones.json'] as Json
  const measures = ['listed', 'handed_over', 'flytipping_reports', 'recycling_point_use']
  need('zones.json', Array.isArray(zones.zones), 'zones are missing')
  for (const zone of zones.zones as unknown[]) {
    need('zones.json', isObject(zone) && typeof zone.name === 'string' && typeof zone.zone_code === 'string', 'a zone has no name')
    cells('zones.json', 'measures', (zone as Json).measures, measures, k)
  }
  cells('zones.json', 'unknown_area', zones.unknown_area, measures, k)

  const flytipping = files['flytipping.json'] as Json
  need('flytipping.json', Array.isArray(flytipping.trend), 'trend is missing')
  for (const week of flytipping.trend as unknown[]) {
    need('flytipping.json', isObject(week), 'a week is not an object')
    assertCell('flytipping.json', 'reports', (week as Json).reports, k)
  }

  assertCouncilData(files['council-data.json'] as Json, k)
  assertExports(files['exports.json'] as Json)

  // The checks above cover what the screens of silo KD read. Each screen
  // silo adds the checks of its own file here.
  const showcase: Partial<Record<keyof Showcase, unknown>> = {}
  for (const file of SNAPSHOT_FILES) showcase[SNAPSHOT_KEYS[file]] = files[file]
  return showcase as Showcase
}
