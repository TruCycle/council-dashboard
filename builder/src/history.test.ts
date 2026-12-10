/**
 * The history rule (review finding BLK-1, decision D-40) and the revision rule
 * (SF-6).
 *
 * History rule: a snapshot of week W publishes a figure of an earlier week E
 * only as the exact cell that the snapshot of week E published. A week with no
 * snapshot gives `no_figure`. The builder never recomputes an earlier week.
 *
 * Revision rule: revision n + 1 of week W keeps hidden every cell that an
 * earlier revision hid, and a figure that an earlier revision showed is known
 * to the reader. When that cannot be made safe, the new revision fails closed.
 *
 * The checks of the published files here are independent of the builder: the
 * reader's lines are made from the files alone, and the cross-week check is a
 * bounded integer search.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  auditLines,
  cell,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  OUTCOME_COUNT_IDS,
  snapshotIndexPath,
  snapshotPath,
  SNAPSHOT_FILES,
  ZONE_MEASURES,
  type Cell,
  type Line,
  type ReportingEvent,
  type SnapshotIndex,
} from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT } from '@council/fixtures'
import { buildSnapshot, buildSnapshotWithReport, type BuildOptions, type SnapshotFiles } from './build'
import { buildFixtureSnapshots } from './build-fixtures'
import { readHistory } from './history'
import { publishSnapshot } from './publish'
import { METHOD_V1_CAPTURED } from './reconcile'
import { runWeek } from './run'
import { SuppressionError } from './suppress'
import { addDays } from './time'

const K = 5
const W = '2026-11-30'
const E = '2026-11-23'

const made: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'council-builder-'))
  made.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

function options(over: Partial<BuildOptions> = {}): BuildOptions {
  return {
    councilId: 'council-a',
    weekStart: W,
    cutoffAt: DEFAULT_CUTOFF_AT,
    publishedAt: '2026-12-07T06:00:00Z',
    nextSnapshotAt: '2026-12-14T06:00:00Z',
    revision: 1,
    methodVersion: 'v1',
    boundaryVersion: 'v1',
    councils: COUNCILS,
    captured: METHOD_V1_CAPTURED,
    ...over,
  }
}

/** The options of week `week`, cut off at the next Monday. */
const weekOptions = (week: string, over: Partial<BuildOptions> = {}): BuildOptions =>
  options({
    weekStart: week,
    cutoffAt: `${addDays(week, 7)}T00:00:00Z`,
    publishedAt: `${addDays(week, 7)}T06:00:00Z`,
    nextSnapshotAt: `${addDays(week, 14)}T06:00:00Z`,
    ...over,
  })

let serial = 0
/** Items of council-a that are listed and stay open (C6), on one day. */
function listed(n: number, day: string, zone = 'a-w01'): ReportingEvent[] {
  return Array.from({ length: n }, () => {
    serial += 1
    return {
      event_id: `h${serial}-l`,
      type: 'item.listed' as const,
      occurred_at: `${day}T09:00:00Z`,
      council_id: 'council-a',
      zone_code: zone,
      item_id: `h${serial}`,
      actor_class: 'resident' as const,
      material: 'wood' as const,
      category: 'Furniture',
    }
  })
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
function readSnapshot(out: string, council: string, id: string): SnapshotFiles {
  const files: Record<string, unknown> = {}
  for (const f of SNAPSHOT_FILES) files[f] = readJson(join(out, snapshotPath(council, id, f)))
  return files as unknown as SnapshotFiles
}
const indexOf = (out: string, council: string): SnapshotIndex =>
  existsSync(join(out, snapshotIndexPath(council))) ? (readJson(join(out, snapshotIndexPath(council))) as SnapshotIndex) : { council_id: council, snapshots: [] }

const hiddenState = (c: Cell) => c.state === 'suppressed' || c.state === 'partial_total'
const NO_FIGURE = cell.noFigure()

// ---------------------------------------------------------------------------
// The reader's view of a snapshot (independent of the builder's figure ids)
// ---------------------------------------------------------------------------

/** The figures of its own week that a snapshot publishes, by the reader's key. */
function ownFigures(files: SnapshotFiles): Map<string, Cell> {
  const w = files['manifest.json'].week_start
  const out = new Map<string, Cell>()
  for (const id of COUNT_IDS) out.set(`${id}@${w}`, files['overview.json'].counts[id])
  const chain = files['chain.json'].stages
  out.set(`HO@${w}`, chain.find((s) => s.id === 'reused_or_recycled')!.cell)
  out.set(`FT@${w}`, chain.find((s) => s.id === 'flytipping_reports')!.cell)
  return out
}

/** The figures of earlier weeks that a snapshot publishes, by the reader's key. */
function earlierFigures(files: SnapshotFiles): Map<string, Cell> {
  const w = files['manifest.json'].week_start
  const out = new Map<string, Cell>()
  const prev = files['overview.json'].previous_week
  if (prev) for (const id of COUNT_IDS) out.set(`${id}@${addDays(w, -7)}`, prev[id])
  for (const f of files['flows.json'].frequency) if (f.week_start !== w) out.set(`HO@${f.week_start}`, f.exchanges)
  for (const t of files['flytipping.json'].trend) if (t.week_start !== w) out.set(`FT@${t.week_start}`, t.reports)
  return out
}

/**
 * The lines of the week of a snapshot, as a reader makes them from the files.
 * Ids carry the week, so the lines of two snapshots can be joined.
 */
function readerLines(files: SnapshotFiles): Line[] {
  const w = files['manifest.json'].week_start
  const own = ownFigures(files)
  const lines: Line[] = []
  const add = (name: string, parts: [string, Cell][], total: [string, Cell]) =>
    lines.push({ name: `${name} @${w}`, parts: parts.map(([, c]) => c), partIds: parts.map(([id]) => `${id}@${w}`), total: total[1], totalId: `${total[0]}@${w}` })
  const C = (id: string): [string, Cell] => [id, own.get(`${id}@${w}`)!]
  const HO: [string, Cell] = ['HO', own.get(`HO@${w}`)!]
  const FT: [string, Cell] = ['FT', own.get(`FT@${w}`)!]
  add('outcomes', OUTCOME_COUNT_IDS.map(C), C('C1'))
  add('C3 + C8', [C('C3'), C('C8')], HO)
  const rows = files['outcomes.json'].rows
  rows.forEach((row) => add(`outcomes ${row.category}`, OUTCOME_COUNT_IDS.map((id) => [`o ${row.category} ${id}`, row.outcomes[id]]), [`o ${row.category}`, row.listed]))
  if (rows.length) {
    add('outcomes listed', rows.map((row) => [`o ${row.category}`, row.listed]), C('C1'))
    for (const id of OUTCOME_COUNT_IDS) add(`outcomes ${id}`, rows.map((row) => [`o ${row.category} ${id}`, row.outcomes[id]]), C(id))
  }
  const flows = files['flows.json']
  const ch = (c: string): [string, Cell] => [`ch ${c}`, flows.by_channel.find((x) => x.channel === c)!.exchanges]
  for (const m of flows.by_material) add(`flows ${m.material}`, EXCHANGE_CHANNELS.map((c) => [`f ${m.material} ${c}`, m.by_channel[c]]), [`f ${m.material}`, m.total])
  for (const c of EXCHANGE_CHANNELS) add(`flows ${c}`, flows.by_material.map((m) => [`f ${m.material} ${c}`, m.by_channel[c]]), ch(c))
  add('flows by channel', EXCHANGE_CHANNELS.map(ch), HO)
  add('flows materials', flows.by_material.map((m) => [`f ${m.material}`, m.total]), HO)
  const zones = files['zones.json']
  const totals: Record<string, [string, Cell]> = { listed: C('C1'), handed_over: HO, flytipping_reports: FT, recycling_point_use: ch('recycling_point') }
  for (const m of ZONE_MEASURES) {
    add(`zones ${m}`, [...zones.zones.map((z): [string, Cell] => [`z ${z.zone_code} ${m}`, z.measures[m]]), [`z unknown ${m}`, zones.unknown_area[m]]], totals[m]!)
  }
  return lines
}

/** A line that says a figure of an earlier week is what a later snapshot shows. */
const sameFigure = (key: string, c: Cell): Line => ({ name: `later view of ${key}`, parts: [c], partIds: [key], total: NO_FIGURE, totalId: `later ${key}` })

// ---------------------------------------------------------------------------
// The independent cross-week check: a bounded integer search
// ---------------------------------------------------------------------------

const CAP = 400
type Dom = [number, number]
function dom(c: Cell): Dom {
  switch (c.state) {
    case 'value':
      return [c.value, c.value]
    case 'zero':
      return [0, 0]
    case 'suppressed':
      return [1, CAP]
    case 'partial_total':
      return [c.at_least, CAP]
    default:
      return [0, CAP]
  }
}
const meet = (a: Dom, b: Dom): Dom => [Math.max(a[0], b[0]), Math.min(a[1], b[1])]

/** Every whole value of part i that agrees with the parts and the total. */
function feasibleValues(parts: Dom[], total: Dom, i: number): number[] {
  let sums = new Set([0])
  parts.forEach((d, j) => {
    if (j === i) return
    const next = new Set<number>()
    for (const s of sums) for (let v = d[0]; v <= d[1] && s + v <= total[1]; v++) next.add(s + v)
    sums = next
  })
  const out: number[] = []
  for (let v = parts[i]![0]; v <= Math.min(parts[i]![1], total[1]); v++) {
    for (const s of sums) {
      if (s + v >= total[0] && s + v <= total[1]) {
        out.push(v)
        break
      }
    }
  }
  return out
}

/**
 * The wards of week A, against the totals of week A as snapshot A and the
 * later snapshot B show them. Returns each hidden ward that the two files
 * together pin, or cap below k.
 */
function crossWeekWardLeaks(a: SnapshotFiles, b: SnapshotFiles): string[] {
  const week = a['manifest.json'].week_start
  const ownA = ownFigures(a)
  const laterB = earlierFigures(b)
  const view = (key: string, extra?: Cell): Dom => {
    let d = dom(ownA.get(key) ?? (extra as Cell))
    const later = laterB.get(key)
    if (later) d = meet(d, dom(later))
    return d
  }
  const recycling = a['flows.json'].by_channel.find((c) => c.channel === 'recycling_point')!.exchanges
  const totals: Record<string, Dom> = {
    listed: view(`C1@${week}`),
    handed_over: view(`HO@${week}`),
    flytipping_reports: view(`FT@${week}`),
    recycling_point_use: dom(recycling),
  }
  const leaks: string[] = []
  const zones = a['zones.json']
  for (const m of ZONE_MEASURES) {
    const cells = [...zones.zones.map((z) => [z.zone_code, z.measures[m]] as const), ['unknown', zones.unknown_area[m]] as const]
    const parts = cells.map(([, c]) => dom(c))
    cells.forEach(([code, c], i) => {
      if (!hiddenState(c)) return
      const values = feasibleValues(parts, totals[m]!, i)
      if (values.length === 0) leaks.push(`${code} ${m}@${week}: no value agrees`)
      else if (values.length === 1) leaks.push(`${code} ${m}@${week}: pinned at ${values[0]}`)
      else if (values.at(-1)! < K) leaks.push(`${code} ${m}@${week}: ${values[0]} to ${values.at(-1)} (below k)`)
    })
  }
  return leaks
}

// ---------------------------------------------------------------------------
// The fixture build: every week of the three councils, in order
// ---------------------------------------------------------------------------

let out = ''
let results: ReturnType<typeof buildFixtureSnapshots> = []
const snapshotsOf = (council: string) =>
  indexOf(out, council)
    .snapshots.slice()
    .reverse()
    .map((s) => readSnapshot(out, council, s.snapshot_id))

beforeAll(() => {
  out = tempDir()
  results = buildFixtureSnapshots(out)
}, 120_000)

describe('history rule on the fixture build (BLK-1)', () => {
  it('every earlier-week figure is the exact cell of the snapshot of that week, or no_figure', () => {
    for (const c of COUNCILS) {
      const byWeek = new Map(snapshotsOf(c.id).map((f) => [f['manifest.json'].week_start, f]))
      let compared = 0
      for (const files of byWeek.values()) {
        for (const [key, shown] of earlierFigures(files)) {
          const week = key.split('@')[1]!
          const earlier = byWeek.get(week)
          const expected = earlier ? ownFigures(earlier).get(key)! : NO_FIGURE
          expect(shown, `${c.id} ${files['manifest.json'].week_start} ${key}`).toEqual(expected)
          if (earlier) compared += 1
        }
      }
      expect(compared).toBeGreaterThan(20)
    }
  })

  it('the three pairs of council-c that leaked in review round 3 leak no hidden ward (integer search)', () => {
    const snaps = new Map(snapshotsOf('council-c').map((f) => [f['manifest.json'].week_start, f]))
    for (const [a, b] of [
      ['2026-10-26', '2026-11-02'],
      ['2026-11-02', '2026-11-09'],
      ['2026-11-09', '2026-11-23'],
    ] as const) {
      const A = snaps.get(a)!
      const B = snaps.get(b)!
      expect(crossWeekWardLeaks(A, B), `${a} with ${b}`).toEqual([])
      // The checker is not empty: week A hides wards, and B shows week A's trend.
      expect(A['zones.json'].zones.some((z) => hiddenState(z.measures.flytipping_reports))).toBe(true)
      expect(earlierFigures(B).has(`FT@${a}`)).toBe(true)
    }
  })

  it('no pair of snapshots of any council leaks a hidden ward (integer search), and the joined lines pass the audit', () => {
    for (const c of COUNCILS) {
      const snaps = snapshotsOf(c.id)
      for (const b of snaps) {
        for (const a of snaps) {
          if (a['manifest.json'].week_start >= b['manifest.json'].week_start) continue
          expect(crossWeekWardLeaks(a, b), `${c.id} ${a['manifest.json'].snapshot_id} with ${b['manifest.json'].snapshot_id}`).toEqual([])
          const joined = [...readerLines(a), ...readerLines(b), ...[...earlierFigures(b)].map(([key, shown]) => sameFigure(key, shown))]
          expect(auditLines(joined), `${c.id} ${a['manifest.json'].week_start} + ${b['manifest.json'].week_start}`).toEqual([])
        }
      }
    }
  })

  it('D-40: council-c 2026-11-16 fails closed, and 2026-11-23 publishes no figure of that week', () => {
    const week = results.find((r) => r.week === '2026-11-16')!
    expect(week.results.find((r) => r.councilId === 'council-c')!.error).toMatch(/^SuppressionError/)
    expect(indexOf(out, 'council-c').snapshots.some((s) => s.week_start === '2026-11-16')).toBe(false)
    const next = readSnapshot(out, 'council-c', '2026-11-23-r1')
    const shown = [...earlierFigures(next)].filter(([key]) => key.endsWith('@2026-11-16'))
    expect(shown.map(([key]) => key).sort()).toEqual([...COUNT_IDS.map((id) => `${id}@2026-11-16`), 'FT@2026-11-16', 'HO@2026-11-16'].sort())
    for (const [key, c] of shown) expect(c, key).toEqual(NO_FIGURE)
  })

  it('every partial_total of every published file has at_least of k or more (SF-7)', () => {
    let partials = 0
    const walk = (value: unknown, k: number): void => {
      if (Array.isArray(value)) value.forEach((v) => walk(v, k))
      else if (typeof value === 'object' && value !== null) {
        const c = value as { state?: unknown; at_least?: unknown }
        if (c.state === 'partial_total') {
          partials += 1
          expect(typeof c.at_least === 'number' && c.at_least >= k).toBe(true)
        }
        Object.values(value).forEach((v) => walk(v, k))
      }
    }
    for (const c of COUNCILS) for (const files of snapshotsOf(c.id)) walk(files, files['manifest.json'].suppression_k)
    expect(partials).toBeGreaterThan(0)
  })
})

describe('history rule on small builds', () => {
  it('with no earlier snapshot, every figure of an earlier week is no_figure', () => {
    const files = buildSnapshot([...listed(12, '2026-11-24'), ...listed(9, '2026-12-01')], options())
    expect(Object.values(files['overview.json'].previous_week!)).toEqual(COUNT_IDS.map(() => NO_FIGURE))
    expect(files['flows.json'].frequency.slice(0, 3).map((f) => f.exchanges)).toEqual([NO_FIGURE, NO_FIGURE, NO_FIGURE])
    expect(files['flytipping.json'].trend.slice(0, 3).map((f) => f.reports)).toEqual([NO_FIGURE, NO_FIGURE, NO_FIGURE])
    // The own week is published as before.
    expect(files['overview.json'].counts.C1).toEqual(cell.value(9))
  })

  it('copies the earlier snapshot and never recomputes the earlier week from events', () => {
    const weekE = buildSnapshot(listed(10, '2026-11-24'), weekOptions(E))
    expect(weekE['overview.json'].counts.C1).toEqual(cell.value(10))
    // Later, the events of week E say 16 (late events). Week W still shows 10.
    const events = [...listed(16, '2026-11-24'), ...listed(9, '2026-12-01')]
    const files = buildSnapshot(events, options({ history: { weeks: { [E]: weekE }, revisions: [] } }))
    expect(files['overview.json'].previous_week).toEqual(weekE['overview.json'].counts)
    expect(files['flows.json'].frequency[2]!.exchanges).toEqual(weekE['flows.json'].frequency[3]!.exchanges)
    expect(files['flytipping.json'].trend[2]!.reports).toEqual(weekE['flytipping.json'].trend[3]!.reports)
  })

  it('a cell that the earlier snapshot hid stays hidden, even when the events now give k or more', () => {
    const weekE = buildSnapshot(listed(3, '2026-11-24'), weekOptions(E))
    expect(weekE['overview.json'].counts.C1).toEqual(cell.suppressed())
    const files = buildSnapshot([...listed(30, '2026-11-24'), ...listed(9, '2026-12-01')], options({ history: { weeks: { [E]: weekE }, revisions: [] } }))
    expect(files['overview.json'].previous_week!.C1).toEqual(cell.suppressed())
  })

  it('audits the earlier snapshot with the new one: an earlier snapshot whose lines give a cell away fails closed', () => {
    const weekE = buildSnapshot([...listed(3, '2026-11-24', 'a-w02'), ...listed(10, '2026-11-24')], weekOptions(E))
    expect(weekE['zones.json'].zones[1]!.measures.listed).toEqual(cell.suppressed())
    // A broken earlier file: the complement of the small ward is shown.
    const broken = structuredClone(weekE)
    expect(broken['zones.json'].zones[0]!.measures.listed.state).not.toBe('value')
    broken['zones.json'].zones[0]!.measures.listed = cell.value(10)
    const row = broken['leaderboard.json'].zones.find((z) => z.label === broken['zones.json'].zones[0]!.name)!
    row.measures.listed = cell.value(10)
    row.handover_rate.denominator = cell.value(10)
    expect(broken['overview.json'].counts.C1).toEqual(cell.value(13))
    expect(() => buildSnapshot(listed(9, '2026-12-01'), options({ history: { weeks: { [E]: broken }, revisions: [] } }))).toThrow(SuppressionError)
    // A file that shows one figure with two cells also fails closed.
    const twoCells = structuredClone(weekE)
    twoCells['zones.json'].zones[0]!.measures.listed = cell.value(10)
    expect(() => buildSnapshot(listed(9, '2026-12-01'), options({ history: { weeks: { [E]: twoCells }, revisions: [] } }))).toThrow(/two cells/)
  })

  it('reads the history from the output folder; a missing snapshot folder is no snapshot', () => {
    const dir = tempDir()
    const events = [...listed(10, '2026-11-24'), ...listed(9, '2026-12-01')]
    runWeek(events, dir, { ...weekOptions(E), councilIds: ['council-a'] })
    expect(readHistory(dir, 'council-a', W).weeks[E]).toBeDefined()
    const [withE] = runWeek(events, dir, { ...options(), councilIds: ['council-a'] })
    expect(withE!.error).toBeUndefined()
    expect(readSnapshot(dir, 'council-a', `${W}-r1`)['overview.json'].previous_week!.C1).toEqual(cell.value(10))

    // The folder of week E is gone (the index still names it): no snapshot of week E.
    const other = tempDir()
    runWeek(events, other, { ...weekOptions(E), councilIds: ['council-a'] })
    rmSync(join(other, 'snapshots/council-a', `${E}-r1`), { recursive: true })
    expect(readHistory(other, 'council-a', W).weeks[E]).toBeUndefined()
    runWeek(events, other, { ...options(), councilIds: ['council-a'] })
    expect(readSnapshot(other, 'council-a', `${W}-r1`)['overview.json'].previous_week!.C1).toEqual(NO_FIGURE)
  })
})

describe('revision rule (SF-6)', () => {
  // Revision 1: wards 10, 3 and 6 (the 6 is hidden as the complement of the 3).
  const r1Events = [...listed(10, '2026-12-01', 'a-w01'), ...listed(3, '2026-12-01', 'a-w02'), ...listed(6, '2026-12-01', 'a-w03')]
  // Late events: ward 3 now has 11. Alone, revision 2 would hide ward 1 (10) as the
  // complement and show ward 3; with revision 1 (ward 1 = 10) that gives ward 2 away.
  const r2Events = [...r1Events, ...listed(5, '2026-12-01', 'a-w03')]
  const ward = (files: SnapshotFiles, i: number) => files['zones.json'].zones[i]!.measures.listed

  it('the case: revision 2 on its own would leak with revision 1', () => {
    const r1 = buildSnapshot(r1Events, options())
    expect([ward(r1, 0), ward(r1, 1), ward(r1, 2)]).toEqual([cell.value(10), cell.suppressed(), cell.suppressed()])
    const alone = buildSnapshot(r2Events, options())
    expect([ward(alone, 0), ward(alone, 1), ward(alone, 2)]).toEqual([cell.suppressed(), cell.suppressed(), cell.value(11)])
    // The reader who keeps ward 1 = 10 from revision 1 finds ward 2.
    const joined = [...readerLines(alone), sameFigure(`z a-w01 listed@${W}`, ward(r1, 0))]
    expect(auditLines(joined).map((f) => f.id)).toContain(`z a-w02 listed@${W}`)
  })

  it('revision 2 keeps hidden what revision 1 hid, and is safe with revision 1', () => {
    const r1 = buildSnapshot(r1Events, options())
    const { files: r2, report } = buildSnapshotWithReport(r2Events, options({ history: { weeks: {}, revisions: [r1] } }))
    expect(ward(r2, 1)).toEqual(cell.suppressed())
    expect(ward(r2, 2).state).toMatch(/suppressed|partial_total/)
    expect(ward(r2, 0)).toEqual(cell.value(10))
    expect(report.forcedHidden).toContain('zones:listed:a-w03')
    // Every cell that revision 1 hid is hidden in revision 2.
    const cellsOf = (f: SnapshotFiles) => readerLines(f).flatMap((l) => l.parts.map((c, i) => [l.partIds![i]!, c] as const).concat([[l.totalId!, l.total]]))
    const now = new Map(cellsOf(r2))
    for (const [id, c] of cellsOf(r1)) if (hiddenState(c)) expect(hiddenState(now.get(id)!), id).toBe(true)
    // With the figure of revision 1 that did not change (ward 1 = 10): nothing is found.
    expect(auditLines([...readerLines(r2), sameFigure(`z a-w01 listed@${W}`, ward(r1, 0))])).toEqual([])
  })

  it('fails closed when a cell that revision 1 hid is now zero; the publish keeps revision 1', () => {
    const dir = tempDir()
    const [first] = runWeek(r1Events, dir, { ...options(), councilIds: ['council-a'] })
    expect(first!.publish).toMatchObject({ status: 'written', snapshotId: `${W}-r1` })
    // A revision 1 that hid ward 5 (a zero now): read from the folder, so change it there.
    const r1 = readSnapshot(dir, 'council-a', `${W}-r1`)
    const tampered = structuredClone(r1)
    tampered['zones.json'].zones[4]!.measures.listed = cell.suppressed()
    expect(() => buildSnapshot(r2Events, options({ history: { weeks: {}, revisions: [tampered] } }))).toThrow(/earlier revision/)
  })

  it('the weekly run applies the rule: revision 2 is written with the cells of revision 1 kept hidden', () => {
    const dir = tempDir()
    runWeek(r1Events, dir, { ...options(), councilIds: ['council-a'] })
    const before = readFileSync(join(dir, snapshotPath('council-a', `${W}-r1`, 'zones.json')), 'utf8')
    const [second] = runWeek(r2Events, dir, { ...options({ cutoffAt: '2026-12-08T00:00:00Z', publishedAt: '2026-12-08T06:00:00Z' }), councilIds: ['council-a'] })
    expect(second!.error).toBeUndefined()
    expect(second!.publish).toMatchObject({ status: 'written', snapshotId: `${W}-r2`, revision: 2 })
    const r2 = readSnapshot(dir, 'council-a', `${W}-r2`)
    expect(ward(r2, 2).state).toMatch(/suppressed|partial_total/)
    expect(readFileSync(join(dir, snapshotPath('council-a', `${W}-r1`, 'zones.json')), 'utf8')).toBe(before)
    // The same run again: nothing new.
    const [third] = runWeek(r2Events, dir, { ...options({ cutoffAt: '2026-12-08T00:00:00Z', publishedAt: '2026-12-08T07:00:00Z' }), councilIds: ['council-a'] })
    expect(third!.publish).toMatchObject({ status: 'unchanged', snapshotId: `${W}-r2` })
  })

  it('publishSnapshot refuses a revision that shows a cell an earlier revision hid, and writes nothing', () => {
    const dir = tempDir()
    publishSnapshot(dir, 'council-a', buildSnapshot(r1Events, options()))
    const alone = buildSnapshot(r2Events, options({ cutoffAt: '2026-12-08T00:00:00Z' }))
    expect(() => publishSnapshot(dir, 'council-a', alone)).toThrow(/revision/)
    expect(existsSync(join(dir, snapshotPath('council-a', `${W}-r2`, 'manifest.json')))).toBe(false)
    expect(indexOf(dir, 'council-a').snapshots.map((s) => s.snapshot_id)).toEqual([`${W}-r1`])
  })
})

describe('review 4 SF-4: the history rule reads the newest revision of an earlier week', () => {
  // Week E has two revisions: revision 2 has 5 more items in ward 3 (C1 19, then 24).
  const r1Events = [...listed(10, '2026-11-24', 'a-w01'), ...listed(3, '2026-11-24', 'a-w02'), ...listed(6, '2026-11-24', 'a-w03')]
  const r2Events = [...r1Events, ...listed(5, '2026-11-24', 'a-w03')]

  it('the build of week W uses revision 2 of week E, not revision 1', () => {
    const dir = tempDir()
    const [first] = runWeek(r1Events, dir, { ...weekOptions(E), councilIds: ['council-a'] })
    expect(first!.publish).toMatchObject({ status: 'written', revision: 1 })
    const later = weekOptions(E, { cutoffAt: '2026-12-01T00:00:00Z', publishedAt: '2026-12-01T06:00:00Z' })
    const [second] = runWeek(r2Events, dir, { ...later, councilIds: ['council-a'] })
    expect(second!.publish).toMatchObject({ status: 'written', revision: 2 })
    expect(readSnapshot(dir, 'council-a', `${E}-r1`)['overview.json'].counts.C1).toEqual(cell.value(19))
    expect(readSnapshot(dir, 'council-a', `${E}-r2`)['overview.json'].counts.C1).toEqual(cell.value(24))

    expect(readHistory(dir, 'council-a', W).weeks[E]!['manifest.json'].revision).toBe(2)
    const [week] = runWeek([...r2Events, ...listed(9, '2026-12-01')], dir, { ...options(), councilIds: ['council-a'] })
    expect(week!.error).toBeUndefined()
    expect(readSnapshot(dir, 'council-a', `${W}-r1`)['overview.json'].previous_week!.C1).toEqual(cell.value(24))
  })
})

describe('review 4 SF-4: a partial_total that an earlier revision published stays hidden', () => {
  const events = [...listed(10, '2026-12-01', 'a-w01'), ...listed(3, '2026-12-01', 'a-w02'), ...listed(6, '2026-12-01', 'a-w03')]

  it('publishSnapshot refuses a revision that shows a figure that revision 1 published as partial_total', () => {
    const dir = tempDir()
    const built = buildSnapshot(events, options())
    expect(built['zones.json'].zones[0]!.measures.listed).toEqual(cell.value(10))
    // Revision 1 published ward 1 as "5+" (in every place that shows it).
    const r1 = structuredClone(built)
    const partial = cell.partialTotal(5)
    r1['zones.json'].zones[0]!.measures.listed = partial
    const row = r1['leaderboard.json'].zones.find((z) => z.label === r1['zones.json'].zones[0]!.name)!
    row.measures.listed = partial
    row.handover_rate.denominator = partial
    row.handover_rate.percent = null
    publishSnapshot(dir, 'council-a', r1)
    expect(() => publishSnapshot(dir, 'council-a', built)).toThrow(/revision 1 hid/)
    expect(existsSync(join(dir, snapshotPath('council-a', `${W}-r2`, 'manifest.json')))).toBe(false)
  })
})

describe('review 4 minor 1: published figures of an earlier week that disagree fail closed', () => {
  const weekE = () => buildSnapshot(listed(10, '2026-11-24'), weekOptions(E))
  const build = (earlier: SnapshotFiles) => buildSnapshot(listed(9, '2026-12-01'), options({ history: { weeks: { [E]: earlier }, revisions: [] } }))

  it('the earlier snapshot as published is fine', () => {
    expect(() => build(weekE())).not.toThrow()
  })

  it('an equation of exact figures only that does not add up (handed over 7, C3 + C8 = 0)', () => {
    const broken = weekE()
    expect(broken['overview.json'].counts.C3).toEqual(cell.zero())
    const seven = cell.value(7)
    broken['flows.json'].frequency[3]!.exchanges = seven
    broken['chain.json'].stages.find((s) => s.id === 'reused_or_recycled')!.cell = seven
    broken['overview.json'].rates.overall_handover.numerator = seven
    expect(() => build(broken)).toThrow(/disagree/)
  })

  it('an inequality of exact figures that does not hold (C7 11 above C1 10)', () => {
    const broken = weekE()
    expect(broken['overview.json'].counts.C1).toEqual(cell.value(10))
    broken['overview.json'].counts.C7 = cell.value(11)
    broken['funnel.json'].stages.find((s) => s.count_id === 'C7')!.cell = cell.value(11)
    expect(() => build(broken)).toThrow(/disagree/)
  })
})
