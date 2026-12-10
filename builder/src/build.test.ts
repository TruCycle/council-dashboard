import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  cellFromCount,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  auditLines,
  findRecoverableCells,
  OUTCOME_COUNT_IDS,
  SNAPSHOT_FILES,
  ZONE_MEASURES,
  type Cell,
  type CountId,
  type Line,
  type ReportingEvent,
} from '@council/contracts'
import {
  CANARY,
  COUNCILS,
  DEFAULT_CUTOFF_AT,
  EDGE_CUTOFF_AT,
  edgeEvents,
  getDefaultEvents,
  weekStarts,
} from '@council/fixtures'
import { assertSnapshot } from '../../web/src/data/assertSnapshot'
import { allScreenLines } from '../../web/src/data/guards'
import { buildSnapshot, buildSnapshotWithReport, publishedLines, type BuildOptions, type SnapshotFiles } from './build'
import { METHOD_V1_CAPTURED, reconcile } from './reconcile'
import { SuppressionError } from './suppress'

const LAST_WEEK = '2026-11-30'

function options(over: Partial<BuildOptions> = {}): BuildOptions {
  return {
    councilId: 'council-a',
    weekStart: LAST_WEEK,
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

const ALL: CountId[] = [...COUNT_IDS]

// ---------------------------------------------------------------------------
// Small synthetic events of council-a
// ---------------------------------------------------------------------------

type Outcome = 'open' | 'p2p' | 'b2c' | 'b2b' | 'drop' | 'failed' | 'withdrawn'
let serial = 0
function item(
  outcome: Outcome,
  extra: { zone?: string | null; day?: string; council?: string; material?: ReportingEvent['material']; category?: string; partner?: string } = {},
): ReportingEvent[] {
  serial += 1
  const id = `t${serial}`
  const day = extra.day ?? '2026-12-01'
  const base = {
    council_id: extra.council ?? 'council-a',
    zone_code: extra.zone === undefined ? 'a-w01' : extra.zone,
    item_id: id,
    actor_class: 'resident' as const,
    material: extra.material ?? ('wood' as const),
    category: extra.category ?? 'Furniture',
  }
  const out: ReportingEvent[] = [{ ...base, event_id: `${id}-l`, type: 'item.listed', occurred_at: `${day}T09:00:00Z` }]
  const later = `${day}T12:00:00Z`
  const hand = (channel: 'p2p' | 'b2c' | 'b2b' | 'recycling_point', partner_route: boolean, partner?: string) =>
    out.push({ ...base, event_id: `${id}-h`, type: 'handover.recorded', occurred_at: later, channel, partner_route, ...(partner ? { partner_org_id: partner } : {}) })
  if (outcome === 'p2p') hand('p2p', false)
  if (outcome === 'b2c') hand('b2c', true, extra.partner ?? 'org-a-01')
  if (outcome === 'b2b') hand('b2b', true, extra.partner ?? 'org-a-02')
  if (outcome === 'drop') hand('recycling_point', true)
  if (outcome === 'failed') out.push({ ...base, event_id: `${id}-f`, type: 'item.check_failed', occurred_at: later })
  if (outcome === 'withdrawn') out.push({ ...base, event_id: `${id}-w`, type: 'item.withdrawn', occurred_at: later })
  return out
}
const many = (n: number, outcome: Outcome, extra: Parameters<typeof item>[1] = {}) =>
  Array.from({ length: n }, () => item(outcome, extra)).flat()

// ---------------------------------------------------------------------------
// Checks of a built snapshot
// ---------------------------------------------------------------------------

const ALLOWED_NUMBER_KEYS = new Set(['percent', 'rank', 'position', 'of', 'quartile', 'revision', 'suppression_k', 'version', 'row_count'])
const BUILDER_RUN_KEYS = new Set(['events_read', 'events_rejected'])

/** Returns every number that is not an allowed kind of number. */
function rawNumbers(value: unknown, path: string[] = [], inCell = false, inRate = false): string[] {
  const bad: string[] = []
  if (typeof value === 'number') {
    const key = path.at(-1) ?? ''
    const ok =
      (inCell && (key === 'value' || key === 'at_least')) ||
      (inRate && key === 'percent') ||
      (ALLOWED_NUMBER_KEYS.has(key) && key !== 'percent') ||
      (path.includes('builder_run') && BUILDER_RUN_KEYS.has(key))
    if (!ok) bad.push(path.join('.'))
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => bad.push(...rawNumbers(v, [...path, String(i)], false, false)))
  } else if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>
    const isCell = typeof obj.state === 'string'
    if (isCell && 'value' in obj && obj.state !== 'value') bad.push(`${path.join('.')} has a value but is ${String(obj.state)}`)
    if (isCell && 'at_least' in obj && obj.state !== 'partial_total') bad.push(`${path.join('.')} has at_least but is ${String(obj.state)}`)
    const isRate = 'numerator' in obj && 'denominator' in obj && 'percent' in obj
    for (const [k, v] of Object.entries(obj)) bad.push(...rawNumbers(v, [...path, k], isCell, isRate))
  }
  return bad
}

function allCells(value: unknown, out: Cell[] = []): Cell[] {
  if (Array.isArray(value)) value.forEach((v) => allCells(v, out))
  else if (typeof value === 'object' && value !== null) {
    if (typeof (value as { state?: unknown }).state === 'string') out.push(value as Cell)
    else Object.values(value).forEach((v) => allCells(v, out))
  }
  return out
}

/**
 * The lines a reader can make from the published files alone, with one id
 * for each figure across files (the reader's own ids, not the builder's).
 * A figure that two places publish must show the same cell in both.
 */
function linesOf(files: SnapshotFiles): Line[] {
  const overview = files['overview.json']
  const outcomes = files['outcomes.json']
  const flows = files['flows.json']
  const zones = files['zones.json']
  const flytipping = files['flytipping.json']
  const chain = files['chain.json']
  const lines: Line[] = []
  const add = (name: string, parts: [string, Cell][], total: [string, Cell]) =>
    lines.push({ name, parts: parts.map(([, c]) => c), partIds: parts.map(([id]) => id), total: total[1], totalId: total[0] })
  const counts = overview.counts
  const C = (id: CountId): [string, Cell] => [id, counts[id]]

  // The handed-over figure (C3 + C8) is in four places: one figure.
  const handed = chain.stages.find((s) => s.id === 'reused_or_recycled')!.cell
  expect(overview.rates.overall_handover.numerator).toEqual(handed)
  expect(flows.frequency.at(-1)!.exchanges).toEqual(handed)
  const HO: [string, Cell] = ['HO', handed]
  const ft = chain.stages.find((s) => s.id === 'flytipping_reports')!.cell
  expect(flytipping.trend.at(-1)!.reports).toEqual(ft)
  const FT: [string, Cell] = ['FT', ft]
  // Rates repeat counts.
  expect(overview.rates.pass.numerator).toEqual(counts.C2)
  expect(overview.rates.peer_handover.numerator).toEqual(counts.C3)
  for (const r of Object.values(overview.rates)) expect(r.denominator).toEqual(counts.C1)
  expect(outcomes.total.listed).toEqual(counts.C1)
  for (const id of OUTCOME_COUNT_IDS) expect(outcomes.total.outcomes[id]).toEqual(counts[id])

  add('overview outcomes', OUTCOME_COUNT_IDS.map(C), C('C1'))
  add('C3 + C8', [C('C3'), C('C8')], HO)
  if (overview.previous_week) {
    const prev = overview.previous_week
    const P = (id: CountId): [string, Cell] => [`prev ${id}`, prev[id]]
    add('previous outcomes', OUTCOME_COUNT_IDS.map(P), P('C1'))
    add('previous C3 + C8', [P('C3'), P('C8')], ['HO prev', flows.frequency.at(-2)!.exchanges])
  }
  outcomes.rows.forEach((row, r) => {
    add(`outcomes row ${r}`, OUTCOME_COUNT_IDS.map((id) => [`out ${r} ${id}`, row.outcomes[id]]), [`out ${r} listed`, row.listed])
  })
  add('outcomes listed', outcomes.rows.map((row, r) => [`out ${r} listed`, row.listed]), C('C1'))
  for (const id of OUTCOME_COUNT_IDS) add(`outcomes ${id}`, outcomes.rows.map((row, r) => [`out ${r} ${id}`, row.outcomes[id]]), C(id))

  const ch = (c: string): [string, Cell] => [`ch ${c}`, flows.by_channel.find((x) => x.channel === c)!.exchanges]
  for (const m of flows.by_material) {
    add(`flows ${m.material}`, EXCHANGE_CHANNELS.map((c) => [`fl ${m.material} ${c}`, m.by_channel[c]]), [`fl ${m.material}`, m.total])
  }
  for (const c of EXCHANGE_CHANNELS) add(`flows ${c}`, flows.by_material.map((m) => [`fl ${m.material} ${c}`, m.by_channel[c]]), ch(c))
  add('flows by channel', EXCHANGE_CHANNELS.map(ch), HO)
  add('flows materials', flows.by_material.map((m) => [`fl ${m.material}`, m.total]), HO)

  const totals: Record<string, [string, Cell]> = { listed: C('C1'), handed_over: HO, flytipping_reports: FT, recycling_point_use: ch('recycling_point') }
  for (const m of ZONE_MEASURES) {
    add(`zones ${m}`, [...zones.zones.map((z): [string, Cell] => [`z ${z.zone_code} ${m}`, z.measures[m]]), [`z unknown ${m}`, zones.unknown_area[m]]], totals[m]!)
  }
  for (const z of flytipping.reports_by_zone) {
    expect(z.reports).toEqual(zones.zones.find((x) => x.zone_code === z.zone_code)!.measures.flytipping_reports)
  }
  // Leaderboard rows repeat the zone figures. Partners add up to b2c + b2b,
  // a sum that is not published.
  for (const row of files['leaderboard.json'].zones) {
    const zone = zones.zones.find((z) => z.name === row.label)!
    expect(row.measures.listed).toEqual(zone.measures.listed)
    expect(row.measures.handed_over).toEqual(zone.measures.handed_over)
  }
  const partners = files['leaderboard.json'].partners
  const B: [string, Cell] = ['b2c + b2b', { state: 'no_figure' }]
  add('partners', partners.map((p): [string, Cell] => [`p ${p.label}`, p.measures.handed_over]), B)
  add('b2c + b2b', [ch('b2c'), ch('b2b')], B)
  return lines
}

const defaultEvents = getDefaultEvents()
/** The councils whose last week can be made safe. Council-c cannot (see below). */
const BUILT = COUNCILS.filter((c) => c.id !== 'council-c')
const builds = new Map(
  BUILT.map((c) => [c.id, buildSnapshotWithReport(defaultEvents, options({ councilId: c.id }))] as const),
)

describe('buildSnapshot with the default events (last week)', () => {
  it('fails closed for council-c: its hidden cells would be capped below k', () => {
    expect(() => buildSnapshot(defaultEvents, options({ councilId: 'council-c' }))).toThrow(SuppressionError)
  })

  for (const council of BUILT) {
    const { files } = builds.get(council.id)!

    it(`${council.id}: makes every snapshot file, and the web app accepts them`, () => {
      expect(Object.keys(files).sort()).toEqual([...SNAPSHOT_FILES].sort())
      expect(() => assertSnapshot('2026-11-30-r1', files)).not.toThrow()
      expect(files['manifest.json']).toMatchObject({
        council: { id: council.id, name: council.name },
        snapshot_id: '2026-11-30-r1',
        week_start: LAST_WEEK,
        cutoff_at: DEFAULT_CUTOFF_AT,
        suppression_k: 5,
        synthetic: true,
        revision: 1,
        files: [...SNAPSHOT_FILES],
      })
    })

    it(`${council.id}: publishes the reconciled counts with cellFromCount`, () => {
      const raw = reconcile(defaultEvents, { councilId: council.id, weekStart: LAST_WEEK, cutoffAt: DEFAULT_CUTOFF_AT, captured: METHOD_V1_CAPTURED })
      for (const id of COUNT_IDS) {
        const expected = METHOD_V1_CAPTURED.includes(id) ? cellFromCount(raw[id]) : { state: 'not_captured' }
        expect(files['overview.json'].counts[id]).toEqual(expected)
      }
      expect(files['funnel.json'].stages.map((s) => s.cell)).toEqual(
        files['funnel.json'].stages.map((s) => files['overview.json'].counts[s.count_id]),
      )
      expect(files['chain.json'].stages[0]!.cell).toEqual(files['overview.json'].counts.C1)
      expect(files['chain.json'].stages.every((s) => s.source === 'trucycle')).toBe(true)
    })

    it(`${council.id}: no raw number leaves the builder and no value is below k`, () => {
      expect(rawNumbers(files)).toEqual([])
      for (const c of allCells(files)) if (c.state === 'value') expect(c.value).toBeGreaterThanOrEqual(5)
    })

    it(`${council.id}: no line of the published files gives a hidden cell away, across files`, () => {
      expect(auditLines(linesOf(files))).toEqual([])
    })

    it(`${council.id}: the screen guard of the web app finds nothing`, () => {
      const showcase = assertSnapshot('2026-11-30-r1', files)
      expect(findRecoverableCells(allScreenLines(showcase))).toEqual([])
    })

    it(`${council.id}: has the fixed parts of the other files`, () => {
      expect(files['council-data.json']).toEqual({ uploads: [], comparisons: [] })
      expect(files['exports.json']).toEqual({ history: [] })
      expect(files['flytipping.json'].clearance).toBeNull()
      expect(files['flytipping.json'].trend.map((t) => t.week_start)).toEqual(weekStarts(4))
      expect(files['flows.json'].frequency.map((t) => t.week_start)).toEqual(weekStarts(4))
      expect(files['leaderboard.json'].council_position).toBeNull()
      expect(files['leaderboard.json'].accounts).toEqual({ enabled: false, rows: null })
      expect(files['zones.json'].zones.map((z) => z.zone_code)).toEqual(council.zones.map((z) => z.zone_code))
      expect(files['zones.json'].zones.map((z) => z.name)).toEqual(council.zones.map((z) => z.name))
      expect(files['operations.json'].builder_run.sum_rule_passed).toBe(true)
      expect(files['operations.json'].builder_run.events_rejected).toBe(0)
    })

    it(`${council.id}: ranks wards from published figures only`, () => {
      const rows = files['leaderboard.json'].zones
      expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1))
      const withRate = rows.filter((r) => r.handover_rate.percent !== null)
      expect(rows.slice(0, withRate.length)).toEqual(withRate)
      const percents = withRate.map((r) => r.handover_rate.percent!)
      expect(percents).toEqual([...percents].sort((a, b) => b - a))
      for (const r of rows) {
        const { numerator, denominator, percent } = r.handover_rate
        if (percent !== null) {
          expect(numerator.state).toBe('value')
          expect(denominator.state).toBe('value')
        }
      }
    })
  }

  it('keeps every council apart: no id, ward, partner, name or canary of another council', () => {
    for (const council of BUILT) {
      const text = JSON.stringify(builds.get(council.id)!.files)
      for (const other of COUNCILS.filter((c) => c.id !== council.id)) {
        const secrets = [other.id, other.name, ...other.zones.flatMap((z) => [z.zone_code, z.name]), ...other.partners.flatMap((p) => [p.partner_org_id, p.label])]
        for (const s of secrets) expect(text.includes(s), `${council.id} shows ${s}`).toBe(false)
      }
      if (council.id !== 'council-b') expect(text.includes(CANARY)).toBe(false)
    }
  })

  it('reads no event of another council into a figure', () => {
    const own = defaultEvents.filter((e) => e.council_id === 'council-a')
    // Change every event of the other councils: the output must not change.
    const noisy = defaultEvents.map((e) => (e.council_id === 'council-a' ? e : { ...e, zone_code: 'a-w01', category: CANARY }))
    expect(buildSnapshot(noisy, options())).toEqual(buildSnapshot(own, options()))
  })

  it('counts a duplicate event once and reports it', () => {
    const own = defaultEvents.filter((e) => e.council_id === 'council-a')
    const twice = buildSnapshot([...own, ...own.slice(0, 10)], options())
    const once = buildSnapshot(own, options())
    expect(twice['operations.json'].builder_run.events_rejected).toBe(10)
    expect({ ...twice, 'operations.json': null }).toEqual({ ...once, 'operations.json': null })
  })

  it('reports the cells that the cross-file loop hid', () => {
    for (const council of BUILT) {
      const { report } = builds.get(council.id)!
      expect(Array.isArray(report.extraHidden)).toBe(true)
    }
  })
})

describe('buildSnapshot: rules', () => {
  it('k = 5: a count of 4 is suppressed and a count of 5 is published', () => {
    const four = buildSnapshot(many(4, 'open'), options())
    expect(four['overview.json'].counts.C1).toEqual({ state: 'suppressed' })
    expect(four['zones.json'].zones[0]!.measures.listed).toEqual({ state: 'suppressed' })
    const five = buildSnapshot(many(5, 'open'), options())
    expect(five['overview.json'].counts.C1).toEqual({ state: 'value', value: 5 })
    expect(five['overview.json'].counts.C6).toEqual({ state: 'value', value: 5 })
    expect(five['zones.json'].zones[0]!.measures.listed).toEqual({ state: 'value', value: 5 })
    expect(five['zones.json'].zones[1]!.measures.listed).toEqual({ state: 'zero' })
  })

  it('a week with no events has real zeros, not suppressed cells', () => {
    const files = buildSnapshot([], options())
    const states = new Set(allCells(files).map((c) => c.state))
    expect(states.has('suppressed')).toBe(false)
    expect(states.has('value')).toBe(false)
    expect(files['overview.json'].counts.C1).toEqual({ state: 'zero' })
    expect(files['overview.json'].rates.overall_handover.percent).toBeNull()
    expect(files['operations.json'].builder_run.events_read).toBe(0)
  })

  it('puts an event with no ward in the unknown area', () => {
    const files = buildSnapshot([...many(6, 'p2p', { zone: null }), ...many(7, 'p2p')], options())
    expect(files['zones.json'].unknown_area.listed).toEqual({ state: 'value', value: 6 })
    expect(files['zones.json'].unknown_area.handed_over).toEqual({ state: 'value', value: 6 })
    expect(files['zones.json'].zones[0]!.measures.listed).toEqual({ state: 'value', value: 7 })
  })

  it('ignores an event of another council for the same item id', () => {
    const events = many(6, 'p2p')
    const foreign = { ...events[0]!, event_id: 'foreign-1', council_id: 'council-b', zone_code: 'b-w01', type: 'item.check_failed' as const }
    expect(buildSnapshot([...events, foreign], options({ captured: ALL }))).toEqual(buildSnapshot(events, options({ captured: ALL })))
  })

  it('needs the cross-file loop: a small partner route hides the handed-over figure', () => {
    // C3 = 40, C8 = 3, C6 = 4. The handed-over figure (C3 + C8) would give C8 away.
    // (With C6 = 0, C1 - C3 would give C8 away, and the build must throw.)
    const events = [...many(40, 'p2p'), ...many(3, 'b2c'), ...many(4, 'open')]
    const { files, report } = buildSnapshotWithReport(events, options())
    expect(files['overview.json'].counts.C3).toEqual({ state: 'value', value: 40 })
    expect(files['overview.json'].counts.C8).toEqual({ state: 'suppressed' })
    const handed = files['chain.json'].stages.find((s) => s.id === 'reused_or_recycled')!.cell
    expect(handed.state).not.toBe('value')
    expect(files['overview.json'].rates.overall_handover.numerator).toEqual(handed)
    expect(files['overview.json'].rates.overall_handover.percent).toBeNull()
    expect(files['flows.json'].frequency.at(-1)!.exchanges).toEqual(handed)
    expect(report.extraHidden.length).toBeGreaterThan(0)
    expect(auditLines(linesOf(files))).toEqual([])
    expect(() => assertSnapshot('2026-11-30-r1', files)).not.toThrow()
  })

  it('throws when the council counts alone give a small count away', () => {
    expect(() => buildSnapshot([...many(40, 'p2p'), ...many(3, 'b2c')], options())).toThrow(SuppressionError)
  })

  it('throws, and makes no snapshot, when a line can only be closed by a council count', () => {
    // Every count captured: C4 = 2 and all other outcomes exact. C1 gives C4 away.
    const events = [...many(30, 'p2p'), ...many(20, 'open'), ...many(2, 'failed')]
    expect(() => buildSnapshot(events, options({ captured: ALL }))).toThrow(SuppressionError)
  })

  it('builds a summer-time week', () => {
    const files = buildSnapshot(edgeEvents, options({ weekStart: '2026-07-06', cutoffAt: EDGE_CUTOFF_AT, captured: ALL }))
    expect(files['manifest.json'].week_start).toBe('2026-07-06')
    expect(files['overview.json'].counts.C1).toEqual({ state: 'suppressed' })
    expect(files['flows.json'].frequency.map((f) => f.week_start)).toEqual(['2026-06-15', '2026-06-22', '2026-06-29', '2026-07-06'])
  })

  it('refuses bad options', () => {
    expect(() => buildSnapshot([], options({ weekStart: '2026-12-01' }))).toThrow(RangeError)
    expect(() => buildSnapshot([], options({ k: 4 }))).toThrow(RangeError)
    expect(() => buildSnapshot([], options({ councilId: 'council-z' }))).toThrow(RangeError)
    expect(() => buildSnapshot([], options({ cutoffAt: 'soon' }))).toThrow(RangeError)
  })

  it('accepts a higher k', () => {
    const files = buildSnapshot(many(9, 'open'), options({ k: 10 }))
    expect(files['overview.json'].counts.C1).toEqual({ state: 'suppressed' })
    expect(files['manifest.json'].suppression_k).toBe(10)
  })

  it('ranks partners by published handovers, and rows with no published figure last', () => {
    const events = [...many(30, 'p2p'), ...many(9, 'b2c', { partner: 'org-a-02' }), ...many(6, 'b2c', { partner: 'org-a-01' }), ...many(7, 'b2b', { partner: 'org-a-03' })]
    const files = buildSnapshot(events, options())
    const partners = files['leaderboard.json'].partners
    expect(partners.map((p) => p.label)).toEqual(['Partner · Blue Heron', 'Partner · Copper Fox', 'Partner · Amber Kite', 'Partner · Dusk Wren'])
    expect(partners.every((p) => p.handover_rate.percent === null && p.measures.listed.state === 'no_figure')).toBe(true)
  })

  it('gives a council position only with 5 or more councils', () => {
    const events = [...many(30, 'p2p'), ...many(20, 'open')]
    expect(buildSnapshot(events, options({ peerRates: [10, 90] }))['leaderboard.json'].council_position).toBeNull()

    const six = ['council-a', 'council-p', 'council-q', 'council-r', 'council-s', 'council-t'].map((id) => ({ id, name: `Test ${id}`, zones: id === 'council-a' ? COUNCILS[0]!.zones : [], partners: [] }))
    // Own rate: 30 of 50 = 60 percent. Two councils are higher.
    const files = buildSnapshot(events, options({ councils: six, peerRates: [90, 70, 50, 40, null] }))
    expect(files['overview.json'].rates.overall_handover.percent).toBe(60)
    // Five councils have a published rate: position 3 of 5, quartile ceil(3 / 5 * 4) = 3.
    expect(files['leaderboard.json'].council_position).toEqual({ position: 3, of: 5, quartile: 3 })
    const top = buildSnapshot(events, options({ councils: six, peerRates: [10, 20, 30, 40, 50] }))
    expect(top['leaderboard.json'].council_position).toEqual({ position: 1, of: 6, quartile: 1 })
    const low = buildSnapshot(events, options({ councils: six, peerRates: [10, 20, null, null] }))
    expect(low['leaderboard.json'].council_position).toBeNull()
  })

  it('gives a percent only when both parts are published values', () => {
    const files = buildSnapshot([...many(30, 'p2p'), ...many(20, 'open')], options())
    expect(files['overview.json'].rates.peer_handover).toEqual({
      numerator: { state: 'value', value: 30 },
      denominator: { state: 'value', value: 50 },
      percent: 60,
    })
    expect(files['overview.json'].rates.pass.percent).toBeNull()
  })
})

describe('builder sources', () => {
  const dir = fileURLToPath(new URL('.', import.meta.url))
  const sources = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))

  it('build no cell by hand: no value cell literal', () => {
    for (const f of sources) {
      const text = readFileSync(join(dir, f), 'utf8')
      expect(/state:\s*['"](value|partial_total)['"]/.test(text), f).toBe(false)
      expect(/cell\.value\(/.test(text), f).toBe(false)
    }
  })

  it('use no clock, no random numbers and no locale in the core', () => {
    for (const f of sources.filter((s) => !['cli.ts', 'build-fixtures.ts', 'publish.ts'].includes(s))) {
      const text = readFileSync(join(dir, f), 'utf8')
      expect(/Date\.now|new Date\(\)|Math\.random|toLocale|Intl\.|localeCompare/.test(text), f).toBe(false)
    }
  })
})

describe('buildSnapshot: an item with no material (review 6 SF-2, mutant G08)', () => {
  /** Handed-over items with no `material` field at all (the field is optional in the contract). */
  const noMaterial = (n: number, outcome: Outcome, category: string) =>
    many(n, outcome, { category }).map((e) => {
      const copy = { ...e } as Partial<ReportingEvent>
      delete copy.material
      return copy as ReportingEvent
    })

  it('puts the item in the same default material in the flows and in its category group', () => {
    const events = [...many(30, 'p2p', { category: 'Furniture', material: 'wood' }), ...noMaterial(20, 'p2p', 'Other bulky'), ...many(15, 'open')]
    expect(events.filter((e) => e.category === 'Other bulky').every((e) => !('material' in e))).toBe(true)
    const files = buildSnapshot(events, options())
    const flows = files['flows.json']
    const material = (m: string) => flows.by_material.find((r) => r.material === m)!.total
    // The flows table counts the item as 'other'.
    expect(material('other')).toEqual({ state: 'value', value: 20 })
    expect(material('mixed').state).toBe('zero')
    // Its group names the same material.
    const groups = (flows.category_groups ?? []).map((g) => ({ categories: g.categories, materials: g.materials }))
    expect(groups).toEqual([
      { categories: ['Furniture'], materials: ['wood'] },
      { categories: ['Other bulky'], materials: ['other'] },
    ])
    // The group lines hold on the published cells, and the guard accepts the file.
    expect(auditLines(publishedLines(files))).toEqual([])
    expect(() => assertSnapshot('2026-11-30-r1', files)).not.toThrow()
  })
})

describe('buildSnapshot: the sum of a category group is published nowhere (review 6 SF-2, mutant N07)', () => {
  // Two groups, each with a hidden cell on both sides. The sum of a group is
  // not published, so the reader does not know it: the shown wood (32) gives
  // nothing away. A plan that treats the sum as a known figure hides wood
  // for no reason, and "hides" the sums, which are never shown.
  it('does not treat the group sum as a known figure, and never hides it', () => {
    const events = [
      ...many(30, 'p2p', { category: 'Furniture', material: 'wood' }),
      ...many(2, 'p2p', { category: 'Mattresses', material: 'wood' }),
      ...many(2, 'p2p', { category: 'Mattresses', material: 'textiles' }),
      ...many(25, 'p2p', { category: 'Small electricals', material: 'electricals' }),
      ...many(1, 'p2p', { category: 'Other bulky', material: 'electricals' }),
      ...many(2, 'p2p', { category: 'Other bulky', material: 'other' }),
      ...many(15, 'open'),
    ]
    const { files, report } = buildSnapshotWithReport(events, options())
    expect((files['flows.json'].category_groups ?? []).map((g) => [g.categories, g.materials])).toEqual([
      [['Furniture', 'Mattresses'], ['textiles', 'wood']],
      [['Other bulky', 'Small electricals'], ['electricals', 'other']],
    ])
    const wood = files['flows.json'].by_material.find((m) => m.material === 'wood')!
    expect(wood.total).toEqual({ state: 'value', value: 32 })
    expect(wood.by_channel.p2p).toEqual({ state: 'value', value: 32 })
    expect(report.extraHidden.filter((id) => id.startsWith('group:') || id.startsWith('flows:'))).toEqual([])
    expect(auditLines(publishedLines(files))).toEqual([])
    expect(() => assertSnapshot('2026-11-30-r1', files)).not.toThrow()
  })
})
