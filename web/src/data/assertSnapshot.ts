// The run-time guard of a snapshot. The web app trusts no file before this
// check passes. A bad file is an error for the user ("The data did not
// load"), never a zero and never a guess.
import {
  ACCOUNT_BANDS,
  CELL_STATES,
  CONTRACT_VERSION,
  COUNT_IDS,
  MIN_ACCOUNTS_FOR_BOARD,
  MIN_COUNCILS_FOR_POSITION,
  SNAPSHOT_FILES,
  SUPPRESSION_K,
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

function isWhole(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

/** True when the object has exactly these keys, so that no other figure travels in it. */
function hasKeys(value: Json, keys: readonly string[]): boolean {
  const own = Object.keys(value).sort()
  const want = [...keys].sort()
  return own.length === want.length && own.every((key, i) => key === want[i])
}

const FILE_LB = 'leaderboard.json'

/** Ranked rows: ranks 1, 2, 3 ... in order, a label, two measures and a rate. */
function assertRankRows(where: string, rows: unknown, k: number): void {
  need(FILE_LB, Array.isArray(rows), `${where} are missing`)
  ;(rows as unknown[]).forEach((row, i) => {
    const at = `${where}[${i}]`
    need(FILE_LB, isObject(row) && hasKeys(row, ['rank', 'label', 'measures', 'handover_rate']), `${at} is not a ranked row`)
    const r = row as Json
    need(FILE_LB, r.rank === i + 1, `${at} is not in rank order`)
    need(FILE_LB, typeof r.label === 'string' && r.label.length > 0, `${at} has no label`)
    need(FILE_LB, isObject(r.measures) && hasKeys(r.measures, ['listed', 'handed_over']), `${at} has bad measures`)
    cells(FILE_LB, `${at}.measures`, r.measures, ['listed', 'handed_over'], k)
    const rate = r.handover_rate
    need(FILE_LB, isObject(rate) && hasKeys(rate, ['numerator', 'denominator', 'percent']), `${at} has a bad rate`)
    cells(FILE_LB, `${at}.handover_rate`, rate, ['numerator', 'denominator'], k)
    const { numerator, denominator, percent } = rate as { numerator: Json; denominator: Json; percent: unknown }
    // A percent is published only when both parts are published values (the
    // rule of the builder). Else a percent could give away a hidden part.
    const both = numerator.state === 'value' && denominator.state === 'value'
    need(FILE_LB, percent === null || (both && isWhole(percent, 0)), `${at} has a percent that its parts do not allow`)
  })
}

/**
 * leaderboard.json (S17):
 * - the council position is null, or a position of MIN_COUNCILS_FOR_POSITION
 *   or more councils, with a quartile, and no other key (no name of a council);
 * - the ranked zones and partners (see assertRankRows);
 * - the accounts board: rows are null, or MIN_ACCOUNTS_FOR_BOARD rows or more
 *   of a rank, a code name and a band of the contract, and only when the board
 *   is enabled.
 */
function assertLeaderboard(board: Json, k: number): void {
  const position = board.council_position
  if (position !== null) {
    need(FILE_LB, isObject(position) && hasKeys(position, ['position', 'of', 'quartile']), 'the council position is bad')
    const p = position as Json
    need(FILE_LB, isWhole(p.of, MIN_COUNCILS_FOR_POSITION), `a position needs ${MIN_COUNCILS_FOR_POSITION} or more councils`)
    need(FILE_LB, isWhole(p.position, 1, p.of as number), 'the position is not one of the councils')
    need(FILE_LB, isWhole(p.quartile, 1, 4), 'the quartile is not 1 to 4')
  }
  assertRankRows('zones', board.zones, k)
  assertRankRows('partners', board.partners, k)

  const accounts = board.accounts
  need(FILE_LB, isObject(accounts) && hasKeys(accounts, ['enabled', 'rows']), 'accounts are missing')
  const { enabled, rows } = accounts as Json
  need(FILE_LB, typeof enabled === 'boolean', 'accounts.enabled is not true or false')
  if (rows === null) return
  need(FILE_LB, enabled === true, 'the accounts board has rows but is not enabled')
  need(FILE_LB, Array.isArray(rows) && rows.length >= MIN_ACCOUNTS_FOR_BOARD, `the accounts board has fewer than ${MIN_ACCOUNTS_FOR_BOARD} rows`)
  ;(rows as unknown[]).forEach((row, i) => {
    need(FILE_LB, isObject(row) && hasKeys(row, ['rank', 'code_name', 'band']), `accounts row ${i} is bad`)
    const r = row as Json
    need(FILE_LB, r.rank === i + 1, `accounts row ${i} is not in rank order`)
    need(FILE_LB, typeof r.code_name === 'string' && r.code_name.length > 0, `accounts row ${i} has no code name`)
    need(FILE_LB, (ACCOUNT_BANDS as readonly unknown[]).includes(r.band), `accounts row ${i} has a band that is not in the contract`)
  })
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
 * - leaderboard.json follows the position, ranking, rate and accounts rules
 *   of the contract (see assertLeaderboard).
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

  assertLeaderboard(files['leaderboard.json'] as Json, k)

  // The checks above cover what the screens of silo KD and S17 read. Each
  // screen silo adds the checks of its own file here.
  const showcase: Partial<Record<keyof Showcase, unknown>> = {}
  for (const file of SNAPSHOT_FILES) showcase[SNAPSHOT_KEYS[file]] = files[file]
  return showcase as Showcase
}
