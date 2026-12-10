/**
 * Test helpers of the builder: build the weeks of a generated data set, read
 * the published snapshots back, and make the lines that a reader knows from
 * the published files alone (with the reader's own ids, not the builder's).
 * Shared by the review 4 (inequalities) and review 5 (category groups) tests.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'
import {
  auditLines,
  cell,
  EXCHANGE_CHANNELS,
  OUTCOME_COUNT_IDS,
  snapshotIndexPath,
  snapshotPath,
  SNAPSHOT_FILES,
  ZONE_MEASURES,
  type Cell,
  type Line,
  type RecoverableCell,
  type SnapshotIndex,
} from '@council/contracts'
import { COUNCILS, generateEvents, weekStarts } from '@council/fixtures'
import { BOUNDARY_VERSION } from '@council/fixtures/boundaries'
import type { SnapshotFiles } from '../build'
import { METHOD_V1_CAPTURED } from '../reconcile'
import { runWeek } from '../run'
import { addDays, ukMidnightUtc } from '../time'

const made: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'council-ineq-'))
  made.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
export function readSnapshot(out: string, council: string, id: string): SnapshotFiles {
  const files: Record<string, unknown> = {}
  for (const f of SNAPSHOT_FILES) files[f] = readJson(join(out, snapshotPath(council, id, f)))
  return files as unknown as SnapshotFiles
}
/** The newest revision of each week of a council, oldest week first. */
export function snapshotsOf(out: string, council: string): SnapshotFiles[] {
  let index: SnapshotIndex
  try {
    index = readJson(join(out, snapshotIndexPath(council))) as SnapshotIndex
  } catch {
    return []
  }
  const newest = new Map<string, string>()
  for (const s of [...index.snapshots].sort((a, b) => a.revision - b.revision)) newest.set(s.week_start, s.snapshot_id)
  return [...newest.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, id]) => readSnapshot(out, council, id))
}

/**
 * Builds the weeks of one data set, oldest first, as the weekly job does. It
 * gives the event loop a turn after each council week, so that a long build
 * does not stop the test runner from hearing from its worker.
 */
export async function buildWeeks(seed: number, councilIds: readonly string[], lastWeek?: string): Promise<{ out: string; failed: string[] }> {
  const events = generateEvents(seed)
  const out = tempDir()
  const failed: string[] = []
  for (const week of weekStarts()) {
    if (lastWeek && week > lastWeek) break
    const cutoffAt = ukMidnightUtc(addDays(week, 7))
    const publishedAt = new Date(Date.parse(cutoffAt) + 6 * 3_600_000).toISOString().replace('.000Z', 'Z')
    const results = runWeek(events, out, {
      councilIds,
      weekStart: week,
      cutoffAt,
      publishedAt,
      nextSnapshotAt: publishedAt,
      revision: 1,
      methodVersion: 'v1',
      boundaryVersion: BOUNDARY_VERSION,
      councils: COUNCILS,
      captured: METHOD_V1_CAPTURED,
    })
    for (const r of results) if (r.error) failed.push(`${r.councilId} ${week}: ${r.error.slice(0, 100)}`)
    await new Promise((done) => setImmediate(done))
  }
  return { out, failed }
}

// ---------------------------------------------------------------------------
// The reader's lines of one snapshot (ids carry the week)
// ---------------------------------------------------------------------------

const NONE = cell.noFigure()
type Part = [id: string, cell: Cell]

export function readerLines(files: SnapshotFiles): Line[] {
  const w = files['manifest.json'].week_start
  const lines: Line[] = []
  const tag = (id: string) => (id.includes('@') ? id : `${id}@${w}`)
  const add = (name: string, parts: Part[], total: Part, relation: Line['relation'] = 'eq') =>
    lines.push({
      name: `${name} @${w}`,
      parts: parts.map(([, c]) => c),
      partIds: parts.map(([id]) => tag(id)),
      total: total[1],
      totalId: tag(total[0]),
      relation,
    })
  /** The same figure shown in one more place. */
  const same = (id: string, c: Cell) => add(`shown again ${id}`, [[id, c]], [`again ${tag(id)}`, NONE])

  const o = files['overview.json']
  const C = (id: string): Part => [id, o.counts[id as keyof typeof o.counts]]
  const chain = files['chain.json'].stages
  const HO: Part = ['HO', chain.find((s) => s.id === 'reused_or_recycled')!.cell]
  const FT: Part = ['FT', chain.find((s) => s.id === 'flytipping_reports')!.cell]
  same('C1', chain.find((s) => s.id === 'offered')!.cell)
  same('HO', o.rates.overall_handover.numerator)
  same('C3', o.rates.peer_handover.numerator)
  same('C2', o.rates.pass.numerator)
  for (const r of Object.values(o.rates)) same('C1', r.denominator)
  for (const s of files['funnel.json'].stages) same(s.count_id, s.cell)

  add('outcomes', OUTCOME_COUNT_IDS.map(C), C('C1'))
  add('C3 + C8', [C('C3'), C('C8')], HO)
  add('C2 <= C1', [C('C2')], C('C1'), 'le')
  add('C7 <= C1', [C('C7')], C('C1'), 'le')
  if (o.previous_week) {
    const prev = addDays(w, -7)
    const P = (id: string): Part => [`${id}@${prev}`, o.previous_week![id as keyof typeof o.counts]]
    add('previous outcomes', OUTCOME_COUNT_IDS.map(P), P('C1'))
    add('previous C2 <= C1', [P('C2')], P('C1'), 'le')
    add('previous C7 <= C1', [P('C7')], P('C1'), 'le')
    const before = files['flows.json'].frequency.find((f) => f.week_start === prev)
    if (before) add('previous C3 + C8', [P('C3'), P('C8')], [`HO@${prev}`, before.exchanges])
  }

  const out = files['outcomes.json']
  same('C1', out.total.listed)
  for (const id of OUTCOME_COUNT_IDS) same(id, out.total.outcomes[id])
  out.rows.forEach((row) => add(`outcomes ${row.category}`, OUTCOME_COUNT_IDS.map((id) => [`o ${row.category} ${id}`, row.outcomes[id]]), [`o ${row.category}`, row.listed]))
  if (out.rows.length) {
    add('outcomes listed', out.rows.map((row) => [`o ${row.category}`, row.listed]), C('C1'))
    for (const id of OUTCOME_COUNT_IDS) add(`outcomes ${id}`, out.rows.map((row) => [`o ${row.category} ${id}`, row.outcomes[id]]), C(id))
  }

  const flows = files['flows.json']
  const ch = (c: string): Part => [`ch ${c}`, flows.by_channel.find((x) => x.channel === c)!.exchanges]
  for (const m of flows.by_material) add(`flows ${m.material}`, EXCHANGE_CHANNELS.map((c) => [`f ${m.material} ${c}`, m.by_channel[c]]), [`f ${m.material}`, m.total])
  for (const c of EXCHANGE_CHANNELS) add(`flows ${c}`, flows.by_material.map((m) => [`f ${m.material} ${c}`, m.by_channel[c]]), ch(c))
  add('flows by channel', EXCHANGE_CHANNELS.map(ch), HO)
  add('flows materials', flows.by_material.map((m) => [`f ${m.material}`, m.total]), HO)
  // The dictionary: p2p "is C3"; b2c, b2b and recycling point are "part of C8".
  add('p2p = C3', [ch('p2p')], C('C3'))
  add('b2c + b2b + recycling point = C8', [ch('b2c'), ch('b2b'), ch('recycling_point')], C('C8'))
  for (const f of flows.frequency) same(`HO@${f.week_start}`, f.exchanges)

  const zones = files['zones.json']
  const zoneCells = (m: string): Part[] => [
    ...zones.zones.map((z): Part => [`z ${z.zone_code} ${m}`, z.measures[m as keyof typeof z.measures]]),
    [`z unknown ${m}`, zones.unknown_area[m as keyof typeof zones.unknown_area]],
  ]
  const totals: Record<string, Part> = { listed: C('C1'), handed_over: HO, flytipping_reports: FT, recycling_point_use: ch('recycling_point') }
  for (const m of ZONE_MEASURES) add(`zones ${m}`, zoneCells(m), totals[m]!)
  const listed = zoneCells('listed')
  const handed = zoneCells('handed_over')
  const rp = zoneCells('recycling_point_use')
  listed.forEach((l, i) => {
    add(`ward ${i} handed_over <= listed`, [handed[i]!], l, 'le')
    add(`ward ${i} recycling_point_use <= handed_over`, [rp[i]!], handed[i]!, 'le')
  })
  for (const z of files['flytipping.json'].reports_by_zone) same(`z ${z.zone_code} flytipping_reports`, z.reports)
  for (const t of files['flytipping.json'].trend) same(`FT@${t.week_start}`, t.reports)

  const lb = files['leaderboard.json']
  const codeOf = new Map(zones.zones.map((z) => [z.name, z.zone_code]))
  for (const row of lb.zones) {
    const code = codeOf.get(row.label)!
    same(`z ${code} listed`, row.measures.listed)
    same(`z ${code} handed_over`, row.measures.handed_over)
    same(`z ${code} listed`, row.handover_rate.denominator)
    same(`z ${code} handed_over`, row.handover_rate.numerator)
  }
  if (lb.partners.length) {
    const B: Part = ['b2c + b2b', NONE]
    add('b2c + b2b', [ch('b2c'), ch('b2b')], B)
    add('partners <= b2c + b2b', lb.partners.map((p): Part => [`p ${p.label}`, p.measures.handed_over]), B, 'le')
    for (const p of lb.partners) same(`p ${p.label}`, p.handover_rate.numerator)
  }
  return lines
}

export const summary = (f: RecoverableCell) => `${f.id} ${f.reason} [${f.lower}, ${f.upper ?? 'no limit'}]`

/**
 * The findings of each snapshot alone, and of all snapshots of the council
 * together. `more` gives more lines that a reader knows for a snapshot (for
 * example the category groups of the true data, review 5 BLK-A).
 */
export function auditCouncil(out: string, council: string, more: (files: SnapshotFiles) => Line[] = () => []): { snapshots: number; findings: string[] } {
  const snaps = snapshotsOf(out, council)
  const lines = (files: SnapshotFiles) => [...readerLines(files), ...more(files)]
  const findings: string[] = []
  for (const files of snaps) for (const f of auditLines(lines(files))) findings.push(`${files['manifest.json'].snapshot_id}: ${summary(f)}`)
  if (snaps.length > 1) for (const f of auditLines(snaps.flatMap(lines))) findings.push(`all weeks: ${summary(f)}`)
  return { snapshots: snaps.length, findings: [...new Set(findings)] }
}
