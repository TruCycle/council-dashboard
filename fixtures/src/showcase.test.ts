import { describe, expect, it } from 'vitest'
import {
  ACCOUNT_BANDS,
  boundaryPath,
  CELL_STATES,
  cellFromCount,
  CONTRACT_VERSION,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  MATERIAL_TYPES,
  MIN_ACCOUNTS_FOR_BOARD,
  OUTCOME_COUNT_IDS,
  SNAPSHOT_FILES,
  snapshotId,
  snapshotPath,
  sumRuleHolds,
  SUPPRESSION_K,
  ZONE_MEASURES,
  type Cell,
  type CouncilFigure,
} from '@council/contracts'
import { CANARY, COUNCILS, showcase, showcaseAccountsBoard, showcaseFiles, showcaseRaw } from './index'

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
  return typeof node === 'object' && node !== null && (node as { source?: unknown }).source === 'council_upload' && 'upload_id' in node
}

const councilA = COUNCILS[0]
if (!councilA) throw new Error('No council-a')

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

  it('keeps the sum rule on its raw counts', () => {
    expect(sumRuleHolds(showcaseRaw.counts)).toBe(true)
    expect(showcaseRaw.by_category).toHaveLength(showcase.outcomes.rows.length)
    for (const row of showcaseRaw.by_category) expect(sumRuleHolds(row.counts)).toBe(true)
    for (const id of ['C1', ...OUTCOME_COUNT_IDS] as const) {
      expect(showcaseRaw.by_category.reduce((sum, row) => sum + row.counts[id], 0)).toBe(showcaseRaw.counts[id])
    }
  })

  it('shows the numbers of the sample screens in the overview', () => {
    const { counts, previous_week, rates } = showcase.overview
    expect(Object.keys(counts)).toEqual([...COUNT_IDS])
    expect(counts.C1).toEqual({ state: 'value', value: 412 })
    expect(counts.C3).toEqual({ state: 'value', value: 97 })
    expect(counts.C6).toEqual({ state: 'value', value: 188 })
    expect(counts.C7).toEqual({ state: 'value', value: 203 })
    expect(counts.C2).toEqual({ state: 'not_captured' })
    expect(counts.C4).toEqual({ state: 'not_captured' })
    expect(counts.C5).toEqual({ state: 'not_captured' })
    for (const id of ['C1', 'C3', 'C6', 'C7', 'C8'] as const) {
      expect(counts[id]).toEqual(cellFromCount(showcaseRaw.counts[id]))
    }
    expect(previous_week?.C1).toEqual({ state: 'value', value: 389 })
    expect(rates.pass.percent).toBeNull()
    expect(rates.peer_handover).toEqual({ numerator: counts.C3, denominator: counts.C1, percent: 24 })
    expect(rates.overall_handover).toEqual({
      numerator: { state: 'value', value: 166 },
      denominator: counts.C1,
      percent: 40,
    })
  })

  it('has outcome rows that agree with the raw counts and the total row', () => {
    const { rows, total } = showcase.outcomes
    expect(total.category).toBe('All categories')
    expect(total.listed).toEqual(showcase.overview.counts.C1)
    for (const id of OUTCOME_COUNT_IDS) expect(total.outcomes[id]).toEqual(showcase.overview.counts[id])
    rows.forEach((row, i) => {
      const raw = showcaseRaw.by_category[i]
      expect(raw?.category).toBe(row.category)
      expect(row.listed).toEqual(cellFromCount(raw?.counts.C1 ?? -1))
      expect(Object.keys(row.outcomes).sort()).toEqual([...OUTCOME_COUNT_IDS].sort())
      for (const id of ['C3', 'C6', 'C8'] as const) {
        // A cell is the cell of its raw count, or it is hidden to protect another cell.
        if (row.outcomes[id].state !== 'suppressed') {
          expect(row.outcomes[id]).toEqual(cellFromCount(raw?.counts[id] ?? -1))
        }
      }
      expect(row.outcomes.C4.state).toBe('not_captured')
      expect(row.outcomes.C5.state).toBe('not_captured')
    })
  })

  it('has a funnel of count ids, in order', () => {
    const ids = showcase.funnel.stages.map((s) => s.count_id)
    expect(ids[0]).toBe('C1')
    expect(new Set(ids).size).toBe(ids.length)
    for (const stage of showcase.funnel.stages) expect(stage.cell).toEqual(showcase.overview.counts[stage.count_id])
  })

  it('has flows for every channel and material, with honest totals', () => {
    const { by_channel, by_material, frequency } = showcase.flows
    expect(by_channel.map((c) => c.channel)).toEqual([...EXCHANGE_CHANNELS])
    expect(by_channel.map((c) => (c.exchanges.state === 'value' ? c.exchanges.value : null))).toEqual([97, 34, 12, 23])
    expect(by_material.map((m) => m.material)).toEqual([...MATERIAL_TYPES])
    for (const row of by_material) {
      const parts = EXCHANGE_CHANNELS.map((ch) => row.by_channel[ch])
      const visible = parts.reduce((sum, c) => sum + (c.state === 'value' ? c.value : 0), 0)
      if (parts.some((c) => c.state === 'suppressed')) {
        expect(row.total).toEqual({ state: 'partial_total', at_least: visible })
      } else {
        expect(row.total).toEqual(cellFromCount(visible))
      }
    }
    expect(frequency.at(-1)).toEqual({ week_start: '2026-11-30', exchanges: { state: 'value', value: 166 } })
    expect(frequency.map((f) => f.week_start)).toEqual([...frequency.map((f) => f.week_start)].sort())
  })

  it('has the twelve wards of council-a in zones, fly-tipping and the leaderboard', () => {
    const { zones, flytipping, leaderboard } = showcase
    expect(zones.layer).toBe('ward')
    expect(zones.zones.map((z) => ({ zone_code: z.zone_code, name: z.name }))).toEqual(councilA.zones)
    for (const z of zones.zones) expect(Object.keys(z.measures)).toEqual([...ZONE_MEASURES])
    expect(Object.keys(zones.unknown_area)).toEqual([...ZONE_MEASURES])
    expect(zones.unknown_area.listed).toEqual({ state: 'value', value: 9 })
    expect(zones.zones[2]?.measures).toEqual({
      listed: { state: 'value', value: 73 },
      handed_over: { state: 'value', value: 27 },
      flytipping_reports: { state: 'value', value: 6 },
      recycling_point_use: { state: 'suppressed' },
    })
    expect(zones.zones[9]?.measures.listed).toEqual({ state: 'suppressed' })
    expect(flytipping.reports_by_zone.map((z) => z.zone_code)).toEqual(councilA.zones.map((z) => z.zone_code))
    flytipping.reports_by_zone.forEach((z, i) => expect(z.reports).toEqual(zones.zones[i]?.measures.flytipping_reports))
    expect(flytipping.trend.at(-1)).toEqual({ week_start: '2026-11-30', reports: { state: 'value', value: 31 } })
    expect(leaderboard.zones.map((r) => r.rank)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1))
    expect([...leaderboard.zones.map((r) => r.label)].sort()).toEqual(councilA.zones.map((z) => z.name).sort())
    expect(leaderboard.zones[0]?.label).toBe(councilA.zones[2]?.name)
    expect(leaderboard.partners.map((r) => r.rank)).toEqual([1, 2, 3, 4])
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
    expect(rows.slice(0, 4)).toEqual([
      { rank: 1, code_name: 'Resident · Quiet Otter', band: '20 or more' },
      { rank: 2, code_name: 'Resident · Tall Birch', band: '10 to 19' },
      { rank: 3, code_name: 'Resident · Red Lantern', band: '10 to 19' },
      { rank: 4, code_name: 'Resident · Soft Harbour', band: '5 to 9' },
    ])
    expect(JSON.stringify(showcaseAccountsBoard)).not.toContain('CANARY')
    expect(JSON.stringify(showcase)).not.toContain('Quiet Otter')
  })

  it('lets no suppressed cell be found by subtraction from a published total', () => {
    // A line with a `value` total must have zero suppressed parts, or two or more.
    const check = (name: string, total: Cell, parts: Cell[]) => {
      const hidden = parts.filter((c) => c.state === 'suppressed').length
      if (total.state === 'value' && hidden === 1) throw new Error(`One suppressed cell can be found: ${name}`)
      if (total.state === 'partial_total') {
        expect(hidden).toBeGreaterThanOrEqual(1)
        expect(total.at_least).toBe(parts.reduce((sum, c) => sum + (c.state === 'value' ? c.value : 0), 0))
      }
    }
    const { rows, total } = showcase.outcomes
    let lines = 0
    for (const row of [...rows, total]) {
      check(`row ${row.category}`, row.listed, OUTCOME_COUNT_IDS.map((id) => row.outcomes[id]))
      lines += 1
    }
    check('column listed', total.listed, rows.map((r) => r.listed))
    for (const id of OUTCOME_COUNT_IDS) {
      check(`column ${id}`, total.outcomes[id], rows.map((r) => r.outcomes[id]))
      lines += 1
    }
    for (const row of showcase.flows.by_material) {
      check(`flows ${row.material}`, row.total, EXCHANGE_CHANNELS.map((ch) => row.by_channel[ch]))
      lines += 1
    }
    expect(lines).toBe(rows.length + 1 + OUTCOME_COUNT_IDS.length + showcase.flows.by_material.length)
    // The showcase keeps an example of the rule: a small count and the cells that protect it.
    const hidden = rows.flatMap((r) => OUTCOME_COUNT_IDS.map((id) => r.outcomes[id])).filter((c) => c.state === 'suppressed')
    expect(hidden.length).toBeGreaterThanOrEqual(4)
  })

  it('links every council figure to an upload, and never adds it to a TruCycle count', () => {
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
    const text = JSON.stringify({ showcase, showcaseRaw })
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
