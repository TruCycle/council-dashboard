import { describe, expect, it } from 'vitest'
import {
  ACCOUNT_BANDS,
  auditLines,
  boundaryPath,
  cell,
  CELL_STATES,
  cellFromCount,
  CONTRACT_VERSION,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  findRecoverableCells,
  ratePercent,
  isMonday,
  MATERIAL_TYPES,
  MIN_ACCOUNTS_FOR_BOARD,
  OUTCOME_COUNT_IDS,
  ROLES,
  SNAPSHOT_FILES,
  snapshotId,
  snapshotPath,
  sumRuleHolds,
  SUPPRESSION_K,
  ZONE_MEASURES,
  type Cell,
  type CouncilFigure,
  type Line,
  type Rate,
} from '@council/contracts'
import {
  CANARY,
  COUNCILS,
  showcase,
  showcaseAccountsBoard,
  showcaseFiles,
  showcaseRaw,
  type ShowcaseSnapshot,
} from './index'

const STATES: readonly string[] = CELL_STATES

function isCell(node: unknown): node is Cell {
  return (
    typeof node === 'object' &&
    node !== null &&
    'state' in node &&
    typeof (node as { state: unknown }).state === 'string' &&
    STATES.includes((node as { state: string }).state)
  )
}

function collect<T>(node: unknown, test: (n: unknown) => n is T, out: T[] = []): T[] {
  if (test(node)) {
    out.push(node)
  } else if (Array.isArray(node)) {
    for (const child of node) collect(child, test, out)
  } else if (typeof node === 'object' && node !== null) {
    for (const child of Object.values(node)) collect(child, test, out)
  }
  return out
}

function isFigure(node: unknown): node is CouncilFigure {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as { source?: unknown }).source === 'council_upload' &&
    'upload_id' in node
  )
}

function isRate(node: unknown): node is Rate {
  return typeof node === 'object' && node !== null && 'numerator' in node && 'denominator' in node && 'percent' in node
}

const councilA = COUNCILS[0]
if (!councilA) throw new Error('No council-a')

const value = (n: number): Cell => ({ state: 'value', value: n })
const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0)
const isExact = (c: Cell): boolean => c.state === 'value' || c.state === 'zero'
const amount = (c: Cell): number => (c.state === 'value' ? c.value : 0)

function must<T>(item: T | undefined | null, what: string): T {
  if (item === undefined || item === null) throw new Error(`Missing: ${what}`)
  return item
}

/**
 * Every line of the showcase: each table row and column of each file, and each
 * line whose parts and total are in different files. It reads the published
 * snapshot only.
 *
 * Each cell has an id. A figure that two files publish (for example C1 in the
 * overview and in the totals row of outcomes) has one id, so the audit of the
 * contract links the files. A sum that no file publishes but a reader can
 * work out (C3 + C8, b2c + b2b) is a total of state `no_figure` with an id.
 */
function showcaseLines(s: ShowcaseSnapshot): Line[] {
  const lines: Line[] = []
  const add = (name: string, parts: [string, Cell][], total: [string, Cell]) =>
    lines.push({ name, parts: parts.map(([, c]) => c), partIds: parts.map(([id]) => id), total: total[1], totalId: total[0] })
  const none = cell.noFigure()
  const { counts, previous_week, rates } = s.overview
  const count = (id: (typeof COUNT_IDS)[number]): [string, Cell] => [id, counts[id]]
  const handedOver: [string, Cell] = ['handed', rates.overall_handover.numerator]
  const channel = (id: string): [string, Cell] => [`channel ${id}`, must(s.flows.by_channel.find((c) => c.channel === id), id).exchanges]
  const weeks = s.flows.frequency.length
  const thisWeekReports: [string, Cell] = [`week ${weeks - 1} reports`, must(s.flytipping.trend.at(-1), 'trend').reports]
  const stage = (id: string): [string, Cell] => [`chain ${id}`, must(s.chain.stages.find((st) => st.id === id), id).cell]
  const comparison = (label: string): [string, Cell] => [
    `comparison ${label}`,
    must(s.councilData.comparisons.find((c) => c.label === label), label).trucycle,
  ]

  // Overview: each listed item has one outcome. C4 and C5 are not captured.
  add('overview outcomes', OUTCOME_COUNT_IDS.map(count), count('C1'))
  if (previous_week) {
    const prev = (id: (typeof COUNT_IDS)[number]): [string, Cell] => [`previous ${id}`, previous_week[id]]
    add('overview previous week', OUTCOME_COUNT_IDS.map(prev), prev('C1'))
    add('previous week handed over', [prev('C3'), prev('C8')], [`week ${weeks - 2} handed`, must(s.flows.frequency.at(-2), 'week').exchanges])
  }
  add('overview handed over = C3 + C8', [count('C3'), count('C8')], handedOver)

  // Outcomes: rows against "listed", columns against the totals row. The
  // totals row is the overview (same ids). C4 + C5 of a row is its residual.
  const { rows, total } = s.outcomes
  const rowCell = (r: number, id: string, c: Cell): [string, Cell] => [`outcomes ${r} ${id}`, c]
  rows.forEach((row, r) => {
    add(`outcomes row ${row.category}`, OUTCOME_COUNT_IDS.map((id) => rowCell(r, id, row.outcomes[id])), rowCell(r, 'C1', row.listed))
  })
  add('outcomes row total', OUTCOME_COUNT_IDS.map((id): [string, Cell] => [id, total.outcomes[id]]), ['C1', total.listed])
  add('outcomes column listed', rows.map((row, r) => rowCell(r, 'C1', row.listed)), ['C1', total.listed])
  for (const id of OUTCOME_COUNT_IDS) {
    add(`outcomes column ${id}`, rows.map((row, r) => rowCell(r, id, row.outcomes[id])), [id, total.outcomes[id]])
  }

  // Funnel: the stages repeat the overview.
  for (const st of s.funnel.stages) add(`funnel ${st.count_id}`, [[`funnel ${st.count_id}`, st.cell]], count(st.count_id))

  // Flows: rows against their totals, columns against by_channel, channels against the counts.
  s.flows.by_material.forEach((row, r) => {
    add(`flows row ${row.material}`, EXCHANGE_CHANNELS.map((ch) => [`flows ${r} ${ch}`, row.by_channel[ch]]), [`flows ${r} total`, row.total])
  })
  for (const ch of EXCHANGE_CHANNELS) {
    add(`flows column ${ch}`, s.flows.by_material.map((row, r) => [`flows ${r} ${ch}`, row.by_channel[ch]]), channel(ch))
  }
  add('flows material totals', s.flows.by_material.map((row, r) => [`flows ${r} total`, row.total]), handedOver)
  add('flows channels, handed over', EXCHANGE_CHANNELS.map(channel), handedOver)
  add('flows frequency, this week', [[`week ${weeks - 1} handed`, must(s.flows.frequency.at(-1), 'week').exchanges]], handedOver)
  add('flows p2p = C3', [channel('p2p')], count('C3'))
  add('flows other channels = C8', [channel('b2c'), channel('b2b'), channel('recycling_point')], count('C8'))

  // Category groups (contract 1.4, review 5 BLK-A): the categories of a group
  // have only the materials of the group, so C3 + C8 of the categories is the
  // flows of the materials (and C3 the p2p cells, C8 the other channels).
  const rowOf = (category: string) => rows.findIndex((row) => row.category === category)
  const materialOf = (m: string) => s.flows.by_material.findIndex((row) => row.material === m)
  ;(s.flows.category_groups ?? []).forEach((g, i) => {
    const o = (c: string, id: 'C3' | 'C8'): [string, Cell] => [`outcomes ${rowOf(c)} ${id}`, must(rows[rowOf(c)], c).outcomes[id]]
    const f = (m: string, ch: (typeof EXCHANGE_CHANNELS)[number]): [string, Cell] => [`flows ${materialOf(m)} ${ch}`, must(s.flows.by_material[materialOf(m)], m).by_channel[ch]]
    const t = (m: string): [string, Cell] => [`flows ${materialOf(m)} total`, must(s.flows.by_material[materialOf(m)], m).total]
    const sides: Record<string, [[string, Cell][], [string, Cell][]]> = {
      handed_over: [g.categories.flatMap((c) => [o(c, 'C3'), o(c, 'C8')]), g.materials.map(t)],
      p2p: [g.categories.map((c) => o(c, 'C3')), g.materials.map((m) => f(m, 'p2p'))],
      partner_channels: [g.categories.map((c) => o(c, 'C8')), g.materials.flatMap((m) => [f(m, 'b2c'), f(m, 'b2b'), f(m, 'recycling_point')])],
    }
    for (const link of g.links) {
      const [left, right] = sides[link]!
      add(`group ${i} ${link} categories`, left, [`group ${i} ${link}`, none])
      add(`group ${i} ${link} materials`, right, [`group ${i} ${link}`, none])
    }
  })

  // Zones: the wards and the unknown area of each measure against the count of the council.
  const zoneTotals: Record<(typeof ZONE_MEASURES)[number], [string, Cell]> = {
    listed: count('C1'),
    handed_over: handedOver,
    flytipping_reports: thisWeekReports,
    recycling_point_use: channel('recycling_point'),
  }
  const ward = (i: number | 'unknown', m: string, c: Cell): [string, Cell] => [`zone ${i} ${m}`, c]
  for (const measure of ZONE_MEASURES) {
    const parts = [
      ...s.zones.zones.map((z, i) => ward(i, measure, z.measures[measure])),
      ward('unknown', measure, s.zones.unknown_area[measure]),
    ]
    add(`zones ${measure}`, parts, zoneTotals[measure])
  }
  add(
    'fly-tipping by ward',
    [
      ...s.flytipping.reports_by_zone.map((z, i) => ward(i, 'flytipping_reports', z.reports)),
      ward('unknown', 'flytipping_reports', s.zones.unknown_area.flytipping_reports),
    ],
    thisWeekReports,
  )

  // Leaderboard: the same wards (same ids), and the partners against the partner channels.
  const board = s.leaderboard
  const wardIndex = (label: string) => s.zones.zones.findIndex((z) => z.name === label)
  for (const [name, pick] of [
    ['listed', (r: (typeof board.zones)[number]) => r.measures.listed],
    ['handed_over', (r: (typeof board.zones)[number]) => r.measures.handed_over],
    ['listed', (r: (typeof board.zones)[number]) => r.handover_rate.denominator],
    ['handed_over', (r: (typeof board.zones)[number]) => r.handover_rate.numerator],
  ] as const) {
    add(
      `leaderboard zones ${name}`,
      [...board.zones.map((r) => ward(wardIndex(r.label), name, pick(r))), ward('unknown', name, s.zones.unknown_area[name])],
      zoneTotals[name],
    )
  }
  // A reader can add the two partner channels. No file publishes the sum.
  add('partner channels', [channel('b2c'), channel('b2b')], ['partner channels', none])
  add('leaderboard partners handed over', board.partners.map((r, i) => [`partner ${i}`, r.measures.handed_over]), ['partner channels', none])
  add('leaderboard partners rate numerators', board.partners.map((r, i) => [`partner ${i}`, r.handover_rate.numerator]), ['partner channels', none])

  // Chain: the stages repeat a count.
  add('chain offered', [count('C1')], stage('offered'))
  add('chain reused', [handedOver], stage('reused_or_recycled'))
  add('chain fly-tipping', [thisWeekReports], stage('flytipping_reports'))

  // Weeks: the four weeks of a series against the four-week figure in council data.
  add('weeks handed over', s.flows.frequency.map((f, i) => [`week ${i} handed`, f.exchanges]), comparison('Items handed over (all routes)'))
  add('weeks fly-tipping', s.flytipping.trend.map((t, i) => [`week ${i} reports`, t.reports]), comparison('Fly-tipping reports'))
  return lines
}

describe('showcase', () => {
  it('has the twelve files of the contract', () => {
    expect(Object.keys(showcase)).toEqual([
      'manifest',
      'overview',
      'outcomes',
      'funnel',
      'flows',
      'zones',
      'flytipping',
      'chain',
      'leaderboard',
      'councilData',
      'exports',
      'operations',
    ])
    expect(Object.keys(showcaseFiles)).toEqual([...SNAPSHOT_FILES])
    expect(showcaseFiles['manifest.json']).toBe(showcase.manifest)
    expect(showcaseFiles['council-data.json']).toBe(showcase.councilData)
    expect(showcaseFiles['operations.json']).toBe(showcase.operations)
  })

  it('has a manifest for council-a, marked synthetic, that lists every snapshot file', () => {
    const m = showcase.manifest
    expect(m.council).toEqual({ id: 'council-a', name: 'Sample Borough Council' })
    expect(m.synthetic).toBe(true)
    expect(m.contract_version).toBe(CONTRACT_VERSION)
    expect(m.suppression_k).toBe(SUPPRESSION_K)
    expect(m.week_start).toBe('2026-11-30')
    expect(m.snapshot_id).toBe(snapshotId('2026-11-30', m.revision))
    expect([...m.files].sort()).toEqual([...SNAPSHOT_FILES].sort())
    expect(m.published_at > m.cutoff_at).toBe(true)
    expect(m.next_snapshot_at > m.published_at).toBe(true)
    expect(() => snapshotPath(m.council.id, m.snapshot_id, 'manifest.json')).not.toThrow()
    expect(m.boundary_version).toBe('v1')
    expect(() => boundaryPath(m.council.id, m.boundary_version)).not.toThrow()
    expect(showcase.zones.boundary_version).toBe(m.boundary_version)
  })

  it('has every cell state, and is JSON', () => {
    const states = new Set(collect(showcase, isCell).map((c) => c.state))
    expect([...states].sort()).toEqual([...CELL_STATES].sort())
    expect(JSON.parse(JSON.stringify(showcase))).toEqual(showcase)
  })

  it('has no published value below the suppression threshold', () => {
    const cells = collect(showcase, isCell)
    expect(cells.length).toBeGreaterThan(150)
    for (const c of cells) {
      if (c.state === 'value') {
        expect(Number.isInteger(c.value)).toBe(true)
        expect(c.value).toBeGreaterThanOrEqual(SUPPRESSION_K)
      }
      if (c.state === 'partial_total') {
        expect(Number.isInteger(c.at_least)).toBe(true)
        expect(c.at_least).toBeGreaterThanOrEqual(SUPPRESSION_K)
      }
    }
  })

  it('has rates whose percent follows from their published parts only', () => {
    const rates = collect(showcase, isRate)
    expect(rates.length).toBeGreaterThanOrEqual(3 + 12 + 4)
    for (const rate of rates) {
      const { numerator: n, denominator: d } = rate
      if (d.state === 'value' && isExact(n)) expect(rate.percent).toBe(ratePercent(amount(n), d.value))
      else expect(rate.percent).toBeNull()
    }
  })

  // -------------------------------------------------------------------------
  // The raw model
  // -------------------------------------------------------------------------

  it('has a raw model in which every line adds up', () => {
    const raw = showcaseRaw
    const { counts } = raw
    expect(sumRuleHolds(counts)).toBe(true)
    expect(counts.C7).toBeLessThanOrEqual(counts.C1)

    // Categories.
    for (const row of raw.by_category) expect(sumRuleHolds(row.counts)).toBe(true)
    for (const id of ['C1', ...OUTCOME_COUNT_IDS] as const) {
      expect(sum(raw.by_category.map((row) => row.counts[id])), id).toBe(counts[id])
    }

    // Exchanges: one handover each. p2p is C3. The other channels are C8.
    const channelSum = (ch: (typeof EXCHANGE_CHANNELS)[number]) => sum(raw.exchanges.map((e) => e.by_channel[ch]))
    expect(channelSum('p2p')).toBe(counts.C3)
    expect(channelSum('b2c') + channelSum('b2b') + channelSum('recycling_point')).toBe(counts.C8)
    for (const row of raw.by_category) {
      const own = raw.exchanges.filter((e) => e.category === row.category)
      expect(sum(own.map((e) => e.by_channel.p2p)), row.category).toBe(row.counts.C3)
      expect(sum(own.map((e) => e.by_channel.b2c + e.by_channel.b2b + e.by_channel.recycling_point)), row.category).toBe(row.counts.C8)
    }
    for (const e of raw.exchanges) expect(raw.by_category.some((row) => row.category === e.category)).toBe(true)
    expect(raw.by_material.map((m) => m.material)).toEqual([...MATERIAL_TYPES])
    for (const row of raw.by_material) {
      for (const ch of EXCHANGE_CHANNELS) {
        const own = raw.exchanges.filter((e) => e.material === row.material)
        expect(row.by_channel[ch]).toBe(sum(own.map((e) => e.by_channel[ch])))
      }
    }

    // Wards and the unknown area.
    expect(raw.by_ward.map((w) => w.zone_code)).toEqual(councilA.zones.map((z) => z.zone_code))
    const wardSum = (m: (typeof ZONE_MEASURES)[number]) => sum(raw.by_ward.map((w) => w[m])) + raw.unknown_area[m]
    expect(wardSum('listed')).toBe(counts.C1)
    expect(wardSum('handed_over')).toBe(counts.C3 + counts.C8)
    expect(wardSum('recycling_point_use')).toBe(channelSum('recycling_point'))
    for (const w of [...raw.by_ward, raw.unknown_area]) expect(w.handed_over).toBeLessThanOrEqual(w.listed)

    // Partners.
    expect(sum(raw.by_partner.map((p) => p.handed_over))).toBe(channelSum('b2c') + channelSum('b2b'))
    expect(raw.by_partner.map((p) => p.label)).toEqual(councilA.partners.map((p) => p.label))

    // Weeks: oldest first. The last week is the week of the snapshot.
    expect(raw.by_week.map((w) => w.week_start)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'])
    for (const w of raw.by_week) {
      expect(isMonday(w.week_start)).toBe(true)
      expect(w.C3 + w.C8 + w.C6).toBeLessThanOrEqual(w.C1)
      expect(w.C7).toBeLessThanOrEqual(w.C1)
    }
    const last = must(raw.by_week.at(-1), 'last week')
    expect(last).toEqual({
      week_start: '2026-11-30',
      C1: counts.C1,
      C3: counts.C3,
      C6: counts.C6,
      C7: counts.C7,
      C8: counts.C8,
      flytipping_reports: wardSum('flytipping_reports'),
    })

    for (const n of collectNumbers(raw)) {
      expect(Number.isInteger(n) && n >= 0).toBe(true)
    }
  })

  it('publishes its raw model and nothing else', () => {
    const raw = showcaseRaw
    const { counts } = raw
    const o = showcase.overview
    for (const id of ['C1', 'C3', 'C6', 'C7', 'C8'] as const) expect(o.counts[id]).toEqual(cellFromCount(counts[id]))
    for (const id of ['C2', 'C4', 'C5'] as const) expect(o.counts[id]).toEqual({ state: 'not_captured' })
    const previous = must(raw.by_week.at(-2), 'previous week')
    for (const id of ['C1', 'C3', 'C6', 'C7', 'C8'] as const) {
      expect(o.previous_week?.[id]).toEqual(cellFromCount(previous[id]))
    }
    expect(Object.keys(o.counts)).toEqual([...COUNT_IDS])
    expect(o.rates.overall_handover.numerator).toEqual(cellFromCount(counts.C3 + counts.C8))

    // A published cell is the cell of its raw count, or it is hidden to protect another cell.
    const same = (published: Cell, rawCount: number, name: string) => {
      if (published.state !== 'suppressed') expect(published, name).toEqual(cellFromCount(rawCount))
    }
    showcase.outcomes.rows.forEach((row, i) => {
      const rawRow = must(raw.by_category[i], 'category')
      expect(row.category).toBe(rawRow.category)
      expect(row.listed).toEqual(cellFromCount(rawRow.counts.C1))
      for (const id of ['C3', 'C6', 'C8'] as const) same(row.outcomes[id], rawRow.counts[id], `${row.category} ${id}`)
      expect(row.outcomes.C4.state).toBe('not_captured')
      expect(row.outcomes.C5.state).toBe('not_captured')
    })
    expect(showcase.outcomes.total.category).toBe('All categories')
    for (const id of OUTCOME_COUNT_IDS) expect(showcase.outcomes.total.outcomes[id]).toEqual(o.counts[id])

    showcase.flows.by_material.forEach((row, i) => {
      const rawRow = must(raw.by_material[i], 'material')
      expect(row.material).toBe(rawRow.material)
      for (const ch of EXCHANGE_CHANNELS) same(row.by_channel[ch], rawRow.by_channel[ch], `${row.material} ${ch}`)
      expect(row.total).toEqual(cellFromCount(sum(EXCHANGE_CHANNELS.map((ch) => rawRow.by_channel[ch]))))
    })
    expect(showcase.flows.by_channel.map((c) => c.channel)).toEqual([...EXCHANGE_CHANNELS])
    expect(showcase.flows.frequency.map((f) => f.exchanges)).toEqual(raw.by_week.map((w) => cellFromCount(w.C3 + w.C8)))
    expect(showcase.flytipping.trend.map((t) => t.reports)).toEqual(raw.by_week.map((w) => cellFromCount(w.flytipping_reports)))
    expect(showcase.flows.frequency.map((f) => f.week_start)).toEqual(raw.by_week.map((w) => w.week_start))
    expect(showcase.flytipping.trend.map((t) => t.week_start)).toEqual(raw.by_week.map((w) => w.week_start))

    expect(showcase.zones.layer).toBe('ward')
    expect(showcase.zones.zones.map((z) => ({ zone_code: z.zone_code, name: z.name }))).toEqual(councilA.zones)
    showcase.zones.zones.forEach((zone, i) => {
      expect(Object.keys(zone.measures)).toEqual([...ZONE_MEASURES])
      for (const m of ZONE_MEASURES) same(zone.measures[m], must(raw.by_ward[i], 'ward')[m], `${zone.name} ${m}`)
    })
    expect(Object.keys(showcase.zones.unknown_area)).toEqual([...ZONE_MEASURES])
    for (const m of ZONE_MEASURES) same(showcase.zones.unknown_area[m], raw.unknown_area[m], `unknown ${m}`)
    expect(showcase.flytipping.reports_by_zone.map((z) => z.zone_code)).toEqual(councilA.zones.map((z) => z.zone_code))
    showcase.flytipping.reports_by_zone.forEach((z, i) => {
      expect(z.reports).toEqual(showcase.zones.zones[i]?.measures.flytipping_reports)
    })
    showcase.leaderboard.partners.forEach((row) => {
      const rawRow = must(raw.by_partner.find((p) => p.label === row.label), row.label)
      same(row.measures.handed_over, rawRow.handed_over, row.label)
    })
  })

  it('shows the main numbers of the sample screens', () => {
    const { counts, previous_week, rates } = showcase.overview
    expect(counts.C1).toEqual(value(412))
    expect(counts.C3).toEqual(value(97))
    expect(counts.C6).toEqual(value(188))
    expect(counts.C7).toEqual(value(203))
    expect(counts.C8).toEqual(value(69))
    expect(previous_week?.C1).toEqual(value(389))
    expect(rates.pass.percent).toBeNull()
    expect(rates.peer_handover).toEqual({ numerator: counts.C3, denominator: counts.C1, percent: 24 })
    expect(rates.overall_handover).toEqual({ numerator: value(166), denominator: counts.C1, percent: 40 })
    expect(showcase.flows.by_channel.map((c) => c.exchanges)).toEqual([value(97), value(34), value(12), value(23)])
    expect(showcase.flows.frequency.at(-1)).toEqual({ week_start: '2026-11-30', exchanges: value(166) })
    expect(showcase.flytipping.trend.at(-1)).toEqual({ week_start: '2026-11-30', reports: value(31) })
    // Contract 1.2: wards 10 and 12 (2 and 3 listed) are suppressed. In 1.1
    // the unknown area (9) was shown, so a reader had 2 + 3 = 412 minus the
    // rest = 5, and each hidden ward was below k. Now it is hidden also.
    expect(showcase.zones.unknown_area.listed).toEqual({ state: 'suppressed' })
    expect(showcase.zones.zones[11]?.measures.listed).toEqual({ state: 'suppressed' })
    // The selected ward of the zones screen.
    expect(showcase.zones.zones[2]?.measures).toEqual({
      listed: value(73),
      handed_over: value(27),
      flytipping_reports: value(6),
      recycling_point_use: { state: 'suppressed' },
    })
    expect(showcase.zones.zones[9]?.measures.listed).toEqual({ state: 'suppressed' })
    expect(showcase.outcomes.rows.map((r) => r.listed)).toEqual([188, 79, 61, 38, 46].map(value))
    expect(showcase.chain.stages.map((s) => s.cell)).toEqual([412, 166, 540, 31].map(value))
  })

  // -------------------------------------------------------------------------
  // Suppression, in one file and across files
  // -------------------------------------------------------------------------

  it('lets no suppressed cell be found by subtraction, in one file or across files', () => {
    const lines = showcaseLines(showcase)
    expect(lines.length).toBeGreaterThan(50)
    // The ids link the files: C1 is in the overview, the outcomes, the funnel, the zones and the chain.
    expect(lines.filter((l) => l.totalId === 'C1' || l.partIds?.includes('C1')).length).toBeGreaterThan(4)
    expect(findRecoverableCells(lines)).toEqual([])

    // The published figures also add up: no line contradicts another.
    for (const line of lines) {
      const visible = sum(line.parts.map(amount))
      if (line.parts.every(isExact) && isExact(line.total)) expect(visible, line.name).toBe(amount(line.total))
      if (line.total.state === 'partial_total') {
        expect(line.parts.some((p) => p.state === 'suppressed'), line.name).toBe(true)
        expect(line.total.at_least, line.name).toBe(visible)
      }
      if (isExact(line.total)) expect(visible, line.name).toBeLessThanOrEqual(amount(line.total))
    }

    // The showcase keeps examples of the rule.
    const hiddenLines = lines.filter((l) => l.parts.some((p) => p.state === 'suppressed'))
    expect(hiddenLines.length).toBeGreaterThan(10)
    expect(lines.filter((l) => l.total.state === 'partial_total').map((l) => l.name)).toEqual(['weeks fly-tipping'])
  })

  it('has a line check that finds a leak when one is made', () => {
    const copy = (): ShowcaseSnapshot => JSON.parse(JSON.stringify(showcase))
    expect(findRecoverableCells(showcaseLines(showcase))).toEqual([])

    // 1. The 1.1 output: show the unknown area again. Wards 10 and 12 are then
    // 2 + 3 = 5 together, so each is below k (a pair with a small sum).
    const leaky = copy()
    leaky.zones.unknown_area.listed = cell.value(showcaseRaw.unknown_area.listed)
    let findings = auditLines(showcaseLines(leaky))
    expect(findings.map((f) => [f.id, f.reason])).toEqual([
      ['zone 9 listed', 'below_k'],
      ['zone 11 listed', 'below_k'],
    ])
    expect(findRecoverableCells(showcaseLines(leaky))).toContain('zones listed')
    expect(findRecoverableCells(showcaseLines(leaky))).toContain('leaderboard zones listed')

    // 2. Show the complement in the outcomes: Mattresses C3 (4) is then pinned by the C3 column.
    const leaky2 = copy()
    const hidden = leaky2.outcomes.rows.filter((r) => r.outcomes.C3.state === 'suppressed')
    expect(hidden.map((r) => r.category)).toEqual(['Mattresses', 'Other bulky'])
    must(hidden[1], 'Other bulky').outcomes.C3 = cell.value(must(showcaseRaw.by_category[4], 'row').counts.C3)
    findings = auditLines(showcaseLines(leaky2))
    // Through the category groups (contract 1.4) the flows of textiles and "other" are pinned too.
    expect(findings.map((f) => [f.id, f.reason, f.lower])).toEqual([
      ['outcomes 3 C3', 'pinned', 4],
      ['flows 2 p2p', 'pinned', 4],
      ['flows 2 total', 'pinned', 4],
      ['flows 7 p2p', 'pinned', 3],
      ['flows 7 total', 'pinned', 3],
    ])

    // Review 5 BLK-A, Repro A: the cells that the showcase published before
    // contract 1.4 (White goods C3 hidden, Mattresses C3 hidden, textiles and
    // "other" hidden in flows). With the category groups, "other" is pinned
    // at 3 by its group, textiles p2p by the p2p column, then Mattresses C3.
    const leakyA = copy()
    const byName = (name: string) => must(leakyA.outcomes.rows.find((r) => r.category === name), name)
    byName('White goods').outcomes.C3 = cell.suppressed()
    byName('Other bulky').outcomes.C3 = cell.value(16)
    byName('Other bulky').listed = cell.value(51)
    byName('White goods').listed = cell.value(74)
    const metal = must(leakyA.flows.by_material.find((m) => m.material === 'metal'), 'metal')
    metal.by_channel.p2p = cell.value(11)
    metal.total = cell.value(28)
    const mixed = must(leakyA.flows.by_material.find((m) => m.material === 'mixed'), 'mixed')
    mixed.by_channel.p2p = cell.value(13)
    mixed.total = cell.value(19)
    leakyA.flows.category_groups = [
      { categories: ['Furniture'], materials: ['furniture', 'wood'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['Mattresses'], materials: ['textiles'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['Other bulky'], materials: ['plastics', 'mixed', 'other'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['Small electricals'], materials: ['electricals'], links: ['handed_over', 'p2p', 'partner_channels'] },
      { categories: ['White goods'], materials: ['metal'], links: ['handed_over', 'p2p', 'partner_channels'] },
    ]
    const pinned = auditLines(showcaseLines(leakyA)).map((f) => [f.id, f.reason, f.lower])
    expect(pinned).toEqual(expect.arrayContaining([['outcomes 1 C3', 'pinned', 11], ['outcomes 3 C3', 'pinned', 4]]))
    // Without the groups (contract 1.3) the same cells pass: the lines are needed.
    leakyA.flows.category_groups = []
    expect(auditLines(showcaseLines(leakyA))).toEqual([])

    // 3. Show a hidden ward of one file in another file: the same id has two states.
    const leaky3 = copy()
    const lastWard = must(leaky3.leaderboard.zones.find((r) => r.label === councilA.zones[11]?.name), 'ward 12')
    lastWard.measures.listed = cell.value(5)
    expect(findRecoverableCells(showcaseLines(leaky3))).toContain('leaderboard zones listed')

    // 4. Publish an exact four-week figure next to one hidden week.
    const leaky4 = copy()
    const row = must(leaky4.councilData.comparisons.find((c) => c.label === 'Fly-tipping reports'), 'row')
    row.trucycle = cell.value(98)
    expect(findRecoverableCells(showcaseLines(leaky4))).toEqual(['weeks fly-tipping'])
  })

  // -------------------------------------------------------------------------
  // Leaderboard
  // -------------------------------------------------------------------------

  it('ranks wards by published figures only', () => {
    const rows = showcase.leaderboard.zones
    expect(rows.map((r) => r.rank)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1))
    expect([...rows.map((r) => r.label)].sort()).toEqual(councilA.zones.map((z) => z.name).sort())
    const zoneOf = new Map(showcase.zones.zones.map((z) => [z.name, z]))
    const order = councilA.zones.map((z) => z.name)
    for (const row of rows) {
      const zone = must(zoneOf.get(row.label), row.label)
      expect(row.measures).toEqual({ listed: zone.measures.listed, handed_over: zone.measures.handed_over })
      expect(row.handover_rate.numerator).toEqual(zone.measures.handed_over)
      expect(row.handover_rate.denominator).toEqual(zone.measures.listed)
    }
    // Rows with a published rate are first, best rate first. Rows with no
    // published rate are last, in the order of their published "listed" count.
    // The order is the order of these keys, so it shows nothing that is hidden.
    const key = (r: (typeof rows)[number]) => [
      r.handover_rate.percent === null ? 1 : 0,
      -(r.handover_rate.percent ?? 0),
      r.measures.listed.state === 'value' ? -r.measures.listed.value : 1,
      order.indexOf(r.label),
    ]
    const sorted = [...rows].sort((a, b) => {
      const [ka, kb] = [key(a), key(b)]
      for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return (ka[i] ?? 0) - (kb[i] ?? 0)
      return 0
    })
    expect(rows.map((r) => r.label)).toEqual(sorted.map((r) => r.label))
    expect(rows.filter((r) => r.handover_rate.percent === null).length).toBeGreaterThanOrEqual(2)
    expect(rows.at(-1)?.handover_rate.percent).toBeNull()
  })

  it('ranks partners by handovers, with no rate', () => {
    const rows = showcase.leaderboard.partners
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4])
    const handed = rows.map((r) => amount(r.measures.handed_over))
    expect(handed).toEqual([...handed].sort((a, b) => b - a))
    for (const row of rows) {
      expect(row.measures.listed).toEqual({ state: 'no_figure' })
      expect(row.handover_rate).toEqual({ numerator: row.measures.handed_over, denominator: { state: 'no_figure' }, percent: null })
    }
  })

  it('has a council position whose quartile follows from the position', () => {
    const position = showcase.leaderboard.council_position
    expect(position).toEqual({ position: 7, of: 12, quartile: 3 })
    if (position !== null) {
      expect(position.quartile).toBe(Math.ceil((position.position / position.of) * 4))
    }
  })

  it('keeps the accounts board off in the showcase (owner decision D-35)', () => {
    expect(showcase.leaderboard.accounts).toEqual({ enabled: false, rows: null })
  })

  it('has a separate synthetic accounts board for the flag of silo KE', () => {
    expect(showcaseAccountsBoard.enabled).toBe(true)
    const rows = showcaseAccountsBoard.rows
    if (rows === null) throw new Error('The board has no rows')
    expect(rows.length).toBeGreaterThanOrEqual(MIN_ACCOUNTS_FOR_BOARD)
    expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1))
    expect(new Set(rows.map((r) => r.code_name)).size).toBe(rows.length)
    const bandIndex = rows.map((r) => (ACCOUNT_BANDS as readonly string[]).indexOf(r.band))
    for (const index of bandIndex) expect(index).toBeGreaterThanOrEqual(0)
    // A higher rank never has a lower band.
    expect(bandIndex).toEqual([...bandIndex].sort((a, b) => b - a))
    expect(new Set(bandIndex).size).toBe(ACCOUNT_BANDS.length)
    for (const row of rows) expect(row.code_name).toMatch(/^Resident · [A-Z][a-z]+ [A-Z][a-z]+$/)
    expect(JSON.stringify(showcase)).not.toContain('Quiet Otter')
  })

  // -------------------------------------------------------------------------
  // Council data, exports, operations
  // -------------------------------------------------------------------------

  it('links every council figure to an accepted upload', () => {
    const figures = collect(showcase, isFigure)
    expect(figures.length).toBeGreaterThan(3)
    const uploads = new Map(showcase.councilData.uploads.map((u) => [u.upload_id, u]))
    expect(uploads.size).toBe(showcase.councilData.uploads.length)
    for (const figure of figures) {
      expect(uploads.get(figure.upload_id)?.version).toBe(figure.version)
      expect(uploads.get(figure.upload_id)?.status).toBe('accepted')
    }
    for (const row of showcase.councilData.comparisons) {
      expect(row.council === null || row.trucycle.state === 'no_figure').toBe(true)
    }
    expect(new Set(showcase.councilData.uploads.map((u) => u.status))).toEqual(
      new Set(['accepted', 'replaced', 'rejected']),
    )
    expect(showcase.chain.stages.some((s) => s.source === 'council_upload')).toBe(true)
  })

  it('has upload records with contract roles, whole periods and no real system name', () => {
    for (const upload of showcase.councilData.uploads) {
      expect(ROLES as readonly string[]).toContain(upload.uploaded_by_role)
      expect(upload.period_start <= upload.period_end).toBe(true)
      expect(upload.uploaded_at.slice(0, 10) >= upload.period_end).toBe(true)
      if (upload.dataset === 'flytipping_clearance') {
        // A weekly file runs from Monday to Sunday.
        expect(isMonday(upload.period_start)).toBe(true)
        expect(Date.parse(upload.period_end) - Date.parse(upload.period_start)).toBe(6 * 86_400_000)
      }
    }
    for (const row of showcase.exports.history) expect(ROLES as readonly string[]).toContain(row.by_role)
    expect(JSON.stringify(showcase)).not.toMatch(/wastedataflow/i)
  })

  it('has export history and an operations record', () => {
    expect(showcase.exports.history).toHaveLength(3)
    for (const row of showcase.exports.history) expect(row.snapshot_id).toMatch(/^\d{4}-\d{2}-\d{2}-r\d+$/)
    expect(showcase.operations.builder_run).toMatchObject({ events_read: 9412, events_rejected: 0, sum_rule_passed: true })
    expect(showcase.operations.isolation_tests.map((t) => t.id)).toEqual([
      'ISO-01',
      'ISO-02',
      'ISO-03',
      'ISO-04',
      'ISO-05',
      'ISO-06',
    ])
  })

  it('does not contain the council-b canary or a council-b or council-c name', () => {
    const text = JSON.stringify({ showcase, showcaseRaw, showcaseAccountsBoard })
    expect(text).not.toContain(CANARY)
    expect(text).not.toContain('CANARY')
    for (const other of COUNCILS.slice(1)) {
      expect(text).not.toContain(other.id)
      expect(text).not.toContain(other.name)
      for (const zone of other.zones) {
        expect(text).not.toContain(`"${zone.zone_code}"`)
        expect(text).not.toContain(zone.name)
      }
    }
  })
})

function collectNumbers(node: unknown, out: number[] = []): number[] {
  if (typeof node === 'number') out.push(node)
  else if (Array.isArray(node)) for (const child of node) collectNumbers(child, out)
  else if (typeof node === 'object' && node !== null) for (const child of Object.values(node)) collectNumbers(child, out)
  return out
}
