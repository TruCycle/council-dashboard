// The run-time guard of a snapshot. The web app trusts no file before this
// check passes. A bad file is an error for the user ("The data did not
// load"), never a zero and never a guess.
import {
  ACCOUNT_BANDS,
  CATEGORY_GROUP_LINKS,
  CELL_STATES,
  COMPARISON_FIGURES,
  CONTRACT_VERSION,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  MIN_ACCOUNTS_FOR_BOARD,
  MIN_COUNCILS_FOR_POSITION,
  isIsoDate,
  isMonday,
  MATERIAL_TYPES,
  ratePercent,
  SNAPSHOT_FILES,
  SUPPRESSION_K,
  UNKNOWN_ZONE,
  UPLOAD_DATASETS,
} from '@council/contracts'
import type { Operations, SnapshotFile } from '@council/contracts'
import type { Showcase } from './showcase'

export class SnapshotError extends Error {
  override name = 'SnapshotError'
  /** The HTTP status, when the server answered with an error. */
  readonly status: number | undefined
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

/**
 * Files that the Worker serves to role `staff` only. Every other role gets a
 * 404 (worker/src/data.ts). The council screens never read them.
 */
export const STAFF_ONLY_FILES = ['operations.json'] as const
export type StaffOnlyFile = (typeof STAFF_ONLY_FILES)[number]
export type CouncilFile = Exclude<SnapshotFile, StaffOnlyFile>
/** The files that every council screen loads. */
export const COUNCIL_FILES: readonly CouncilFile[] = SNAPSHOT_FILES.filter(
  (file): file is CouncilFile => !(STAFF_ONLY_FILES as readonly string[]).includes(file),
)

/** The same pattern as the safe id of the contract. */
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/

/** Which key of the showcase each council file fills. */
export const SNAPSHOT_KEYS: Record<CouncilFile, keyof Showcase> = {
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
    // The same rule as assertRate: a percent is published only from two
    // published values, and it is the rounded share. A different whole number
    // would still be a figure the parts do not support.
    const both = numerator.state === 'value' && denominator.state === 'value'
    if (percent !== null) {
      need(FILE_LB, both && isWhole(percent, 0), `${at} has a percent that its parts do not allow`)
      const expected = ratePercent(numerator.value as number, denominator.value as number)
      need(FILE_LB, percent === expected, `${at} has a percent that is not the rounded share of its parts`)
    }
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
 * Checks one rate (review round 3, SF-2). A percent is published only when
 * both parts are published exactly:
 * - numerator and denominator are "value" cells: the percent is null or the
 *   number ratePercent(n, d) of the contract (exact, round half up; the
 *   builder uses the same function, review round 7 BLK-1);
 * - the numerator is "zero" and the denominator a "value": null or 0 (the
 *   builder gives null, the fixtures give 0; neither tells anything new);
 * - any other pair: the percent is null. So a percent never travels with a
 *   hidden part.
 */
function assertRate(file: string, where: string, value: unknown, k: number): void {
  need(file, isObject(value), `${where} is missing`)
  const rate = value as Json
  assertCell(file, `${where}.numerator`, rate.numerator, k)
  assertCell(file, `${where}.denominator`, rate.denominator, k)
  need(file, 'percent' in rate, `${where}.percent is missing`)
  const { percent } = rate
  if (percent === null) return
  const n = rate.numerator as Json
  const d = rate.denominator as Json
  need(file, typeof percent === 'number' && Number.isFinite(percent), `${where}.percent is not a number or null`)
  need(file, d.state === 'value', `${where}.percent must be null: the denominator is not a published value`)
  const expected =
    n.state === 'value' ? ratePercent(n.value as number, d.value as number) : n.state === 'zero' ? 0 : null
  need(file, expected !== null, `${where}.percent must be null: the numerator is not a published value`)
  need(file, percent === expected, `${where}.percent is not the rounded share of its parts`)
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
    // Contract 1.3 (review 4 minor 2): a TruCycle figure names the figure that it is, so the guard can audit it.
    if (c.figure !== undefined || (c.trucycle as Json).state !== 'no_figure') {
      need(file, (COMPARISON_FIGURES as readonly unknown[]).includes(c.figure), 'a TruCycle figure of a comparison has no known figure id')
    }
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

/** True when the contract version of the manifest is 1.4.0 or later (the major version is checked before). */
function hasCategoryGroups(version: unknown): boolean {
  const m = typeof version === 'string' ? /^(\d+)\.(\d+)\.\d+$/.exec(version) : null
  return m !== null && (Number(m[1]) > 1 || Number(m[2]) >= 4)
}

/**
 * Contract 1.4 (review 5 BLK-A): `flows.category_groups`. A 1.4 file must
 * have it; a 1.3 file may not have it (the guard then has no group lines, as
 * before). Each group names rows of outcomes.json and of flows.json, each
 * category and material is in one group at most, and `links` are of the
 * contract and have `handed_over`. Fail closed: when flows are published,
 * every material that is not zero, and every category whose C3 or C8 is not
 * zero, is in a group (a builder that leaves one out would hide a link).
 */
function assertCategoryGroups(files: Record<CouncilFile, unknown>, materials: unknown[]): void {
  const file = 'flows.json'
  const manifest = files['manifest.json'] as Json
  const flows = files['flows.json'] as Json
  const groups = flows.category_groups
  if (groups === undefined) {
    need(file, !hasCategoryGroups(manifest.contract_version), 'category_groups is missing (contract 1.4)')
    return
  }
  need(file, Array.isArray(groups), 'category_groups is not a list')
  const rows = ((files['outcomes.json'] as Json).rows as Json[]).map((row) => row.category)
  const seenCategories: unknown[] = []
  const seenMaterials: unknown[] = []
  for (const group of groups as unknown[]) {
    need(file, isObject(group) && hasKeys(group, ['categories', 'materials', 'links']), 'a category group is bad')
    const g = group as Json
    need(file, Array.isArray(g.categories) && g.categories.length > 0, 'a category group has no categories')
    need(file, Array.isArray(g.materials) && g.materials.length > 0, 'a category group has no materials')
    need(file, Array.isArray(g.links) && g.links.includes('handed_over'), 'a category group has no handed_over link')
    for (const c of g.categories as unknown[]) need(file, typeof c === 'string' && rows.includes(c), 'a category group names a category that is not a row of outcomes.json')
    for (const m of g.materials as unknown[]) need(file, materials.includes(m), 'a category group names a material that is not a row of flows.json')
    for (const l of g.links as unknown[]) need(file, (CATEGORY_GROUP_LINKS as readonly unknown[]).includes(l), 'a category group has a link that is not of the contract')
    uniqueOf(file, g.links as unknown[], 'category group link')
    seenCategories.push(...(g.categories as unknown[]))
    seenMaterials.push(...(g.materials as unknown[]))
  }
  uniqueOf(file, seenCategories, 'category of a category group')
  uniqueOf(file, seenMaterials, 'material of a category group')
  if (materials.length === 0) return
  const notZero = (c: unknown) => isObject(c) && c.state !== 'zero' && c.state !== 'not_captured'
  for (const row of flows.by_material as Json[]) {
    need(file, !notZero(row.total) || seenMaterials.includes(row.material), 'a material with exchanges is in no category group')
  }
  for (const row of (files['outcomes.json'] as Json).rows as Json[]) {
    const o = row.outcomes as Json
    need(file, !(notZero(o.C3) || notZero(o.C8)) || seenCategories.includes(row.category), 'a category with handovers is in no category group')
  }
}

/**
 * The checks of silo KG: flows.json, zones.json, flytipping.json and
 * chain.json, in the shapes of the contract, with the lists of the contract
 * (channels, materials, source kinds). A council figure is a plain number
 * of source `council_upload`, never a cell. It runs after the checks of the
 * zones and of the trend above.
 */
function assertKgFiles(files: Record<CouncilFile, unknown>, k: number): void {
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
  assertCategoryGroups(files, materials)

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
 * - leaderboard.json follows the position, ranking, rate and accounts rules
 *   of the contract (see assertLeaderboard).
 * - council-data.json and exports.json have the shape of the contract (silo
 *   KF): see assertCouncilData and assertExports.
 */
export function assertSnapshot(snapshotId: string, files: Record<CouncilFile, unknown>): Showcase {
  for (const file of COUNCIL_FILES) need(file, isObject(files[file]), 'the file is not an object')

  const manifest = files['manifest.json'] as Json
  const rawK = manifest.suppression_k
  need(
    'manifest.json',
    typeof rawK === 'number' && Number.isSafeInteger(rawK) && rawK >= SUPPRESSION_K,
    `suppression_k must be a whole number of ${SUPPRESSION_K} or more`,
  )
  const k = rawK as number
  for (const file of COUNCIL_FILES) assertCellsDeep(file, file.replace('.json', ''), files[file], k)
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
  need('overview.json', isObject(overview.rates), 'rates are missing')
  for (const name of ['pass', 'peer_handover', 'overall_handover']) {
    assertRate('overview.json', `rates.${name}`, (overview.rates as Json)[name], k)
  }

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

  assertCouncilData(files['council-data.json'] as Json, k)
  assertExports(files['exports.json'] as Json)

  assertKgFiles(files, k)

  // The checks above cover what the screens of silos KD, KE, KF, KG and KH read. Each screen
  // silo adds the checks of its own file here.
  // R-23 refuses `o[k] = v` (review 10 SF-1), so the object is built from entries.
  const showcase: Partial<Record<keyof Showcase, unknown>> = Object.fromEntries(
    COUNCIL_FILES.map((file) => [SNAPSHOT_KEYS[file], files[file]]),
  )
  return showcase as Showcase
}

function hasCell(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasCell)
  if (!isObject(value)) return false
  return 'state' in value || Object.values(value).some(hasCell)
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))
}

/**
 * Checks operations.json (role staff only). It holds the facts of the
 * builder run of this council and the isolation results: never a figure of
 * residents, so it has no cell. A key that the contract does not name is
 * not read and not shown.
 */
export function assertOperations(value: unknown): Operations {
  const file = 'operations.json'
  need(file, isObject(value), 'the file is not an object')
  const ops = value as Json
  need(file, !hasCell(ops), 'the file has a cell (it must hold run facts only)')
  const run = ops.builder_run
  need(file, isObject(run), 'builder_run is missing')
  const r = run as Json
  need(file, isTime(r.started_at) && isTime(r.finished_at), 'the run times are not UTC times')
  need(file, isCount(r.events_read) && isCount(r.events_rejected), 'the event counts are not whole numbers of 0 or more')
  need(file, typeof r.sum_rule_passed === 'boolean', 'sum_rule_passed is not true or false')
  need(file, Array.isArray(ops.isolation_tests), 'isolation_tests is missing')
  for (const test of ops.isolation_tests as unknown[]) {
    need(
      file,
      isObject(test) && typeof test.id === 'string' && /^[A-Z]{2,5}-\d{2}$/.test(test.id) && typeof test.passed === 'boolean',
      'an isolation result is not an id and true or false',
    )
  }
  return {
    builder_run: {
      started_at: r.started_at as string,
      finished_at: r.finished_at as string,
      events_read: r.events_read as number,
      events_rejected: r.events_rejected as number,
      sum_rule_passed: r.sum_rule_passed as boolean,
    },
    isolation_tests: (ops.isolation_tests as Json[]).map((t) => ({ id: t.id as string, passed: t.passed as boolean })),
  }
}
