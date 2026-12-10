// The run-time guard of a snapshot. The web app trusts no file before this
// check passes. A bad file is an error for the user ("The data did not
// load"), never a zero and never a guess.
import {
  CELL_STATES,
  CONTRACT_VERSION,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  isMonday,
  MATERIAL_TYPES,
  SNAPSHOT_FILES,
  SUPPRESSION_K,
  UNKNOWN_ZONE,
} from '@council/contracts'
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

function isMondayDate(value: unknown): value is string {
  return typeof value === 'string' && isMonday(value)
}

function uniqueOf(file: string, values: unknown[], what: string): void {
  need(file, new Set(values).size === values.length, `a ${what} is there twice`)
}

/** A list of weeks: each a Monday and a cell, oldest first. */
function weeks(file: string, list: unknown, key: string, k: number): void {
  need(file, Array.isArray(list), `the weeks of ${key} are missing`)
  const starts = (list as unknown[]).map((week) => {
    need(file, isObject(week) && isMondayDate(week.week_start), 'a week does not start on a Monday')
    assertCell(file, key, (week as Json)[key], k)
    return (week as Json).week_start as string
  })
  need(file, starts.every((s, i) => i === 0 || s > starts[i - 1]!), 'the weeks are not oldest first')
}

/**
 * The checks of silo KG: flows.json, zones.json, flytipping.json and
 * chain.json, in the shapes of the contract, with the lists of the contract
 * (channels, materials, source kinds). A council figure is a plain number
 * of source `council_upload`, never a cell. It runs after the checks of the
 * zones and of the trend above.
 */
function assertKgFiles(files: Record<SnapshotFile, unknown>, k: number): void {
  const manifest = files['manifest.json'] as Json

  const flows = files['flows.json'] as Json
  need('flows.json', Array.isArray(flows.by_channel) && Array.isArray(flows.by_material), 'by_channel or by_material is missing')
  const channels = (flows.by_channel as unknown[]).map((row) => {
    need('flows.json', isObject(row) && (EXCHANGE_CHANNELS as readonly unknown[]).includes(row.channel), 'a channel is not of the contract')
    assertCell('flows.json', 'exchanges', (row as Json).exchanges, k)
    return (row as Json).channel
  })
  need('flows.json', channels.length === EXCHANGE_CHANNELS.length, 'by_channel needs each channel once')
  uniqueOf('flows.json', channels, 'channel')
  const materials = (flows.by_material as unknown[]).map((row) => {
    need('flows.json', isObject(row) && (MATERIAL_TYPES as readonly unknown[]).includes(row.material), 'a material is not of the contract')
    cells('flows.json', 'by_channel', (row as Json).by_channel, EXCHANGE_CHANNELS, k)
    assertCell('flows.json', 'total', (row as Json).total, k)
    return (row as Json).material
  })
  uniqueOf('flows.json', materials, 'material')
  weeks('flows.json', flows.frequency, 'exchanges', k)

  const zones = files['zones.json'] as Json
  need('zones.json', zones.layer === 'ward', 'the layer is not "ward"')
  need('zones.json', zones.boundary_version === manifest.boundary_version, 'the boundary version is not the one of the manifest')
  const codes = (zones.zones as Json[]).map((zone) => {
    need('zones.json', SAFE_ID.test(zone.zone_code as string), 'a ward code is not safe')
    need('zones.json', zone.zone_code !== UNKNOWN_ZONE, 'a ward has the code of the unknown area')
    return zone.zone_code
  })
  uniqueOf('zones.json', codes, 'ward code')

  const flytipping = files['flytipping.json'] as Json
  need('flytipping.json', Array.isArray(flytipping.reports_by_zone), 'reports_by_zone is missing')
  const byZone = flytipping.reports_by_zone as unknown[]
  need('flytipping.json', byZone.length === codes.length, 'reports_by_zone does not have one row for each ward of zones.json')
  byZone.forEach((row, i) => {
    const zone = (zones.zones as Json[])[i]!
    need('flytipping.json', isObject(row) && row.zone_code === zone.zone_code, 'a row is not the ward of zones.json')
    need('flytipping.json', (row as Json).name === zone.name, 'a ward name is not the name of zones.json')
    assertCell('flytipping.json', 'reports', (row as Json).reports, k)
  })
  weeks('flytipping.json', flytipping.trend, 'reports', k)
  const clearance = flytipping.clearance
  need('flytipping.json', clearance === null || Array.isArray(clearance), 'clearance is not a list or null')
  for (const figure of (clearance as unknown[] | null) ?? []) {
    need('flytipping.json', isObject(figure) && figure.source === 'council_upload', 'a clearance figure is not of source council_upload')
    const f = figure as Json
    need('flytipping.json', typeof f.value === 'number' && Number.isFinite(f.value) && f.value >= 0, 'a clearance figure has a bad value')
    need(
      'flytipping.json',
      typeof f.label === 'string' && typeof f.unit === 'string' && typeof f.upload_id === 'string',
      'a clearance figure has no label, unit or upload',
    )
    need('flytipping.json', typeof f.version === 'number' && Number.isSafeInteger(f.version) && f.version >= 1, 'a clearance figure has a bad version')
  }

  const chain = files['chain.json'] as Json
  need('chain.json', Array.isArray(chain.stages) && Array.isArray(chain.patterns), 'stages or patterns are missing')
  const stageIds = (chain.stages as unknown[]).map((stage) => {
    need('chain.json', isObject(stage) && typeof stage.id === 'string' && typeof stage.label === 'string', 'a stage has no id or label')
    const source = (stage as Json).source
    need('chain.json', source === 'trucycle' || source === 'council_upload', 'a stage has a source that is not of the contract')
    assertCell('chain.json', 'stage', (stage as Json).cell, k)
    return (stage as Json).id
  })
  uniqueOf('chain.json', stageIds, 'stage id')
  for (const pattern of chain.patterns as unknown[]) {
    need('chain.json', isObject(pattern) && typeof pattern.id === 'string' && typeof pattern.label === 'string', 'a pattern has no id or label')
    assertCell('chain.json', 'pattern', (pattern as Json).cell, k)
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

  assertKgFiles(files, k)

  // The checks above cover what the screens of silo KD read. Each screen
  // silo adds the checks of its own file here.
  const showcase: Partial<Record<keyof Showcase, unknown>> = {}
  for (const file of SNAPSHOT_FILES) showcase[SNAPSHOT_KEYS[file]] = files[file]
  return showcase as Showcase
}
