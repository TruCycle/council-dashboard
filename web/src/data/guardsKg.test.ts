import { auditLines, cell } from '@council/contracts'
import { showcase } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { standin } from '../test/standin'
import { standinKg } from '../test/standinKg'
import { allScreenLines, chainLines, flowLines, flytippingLines, screenIsUnsafe, screenLines, unsafeLineNames, type GuardedScreen } from './guards'
import type { Showcase } from './showcase'

const KG: GuardedScreen[] = ['S5', 'S6', 'S7', 'S8', 'S16']
const ALL: GuardedScreen[] = ['S2', 'S3', 'S4', ...KG]

function changed(change: (data: Showcase) => void, from: Showcase = standinKg): Showcase {
  const copy = structuredClone(from)
  change(copy)
  return copy
}

const unsafeScreens = (data: Showcase) => ALL.filter((s) => screenIsUnsafe(data, s))
const findingIds = (data: Showcase) => auditLines(allScreenLines(data)).map((f) => [f.id, f.reason])

describe('screen guard of silo KG: clean data', () => {
  it('finds nothing in the KG stand-in, on any screen, with every line of every screen together', () => {
    expect(findingIds(standinKg)).toEqual([])
    expect(unsafeScreens(standinKg)).toEqual([])
    expect(allScreenLines(standinKg).length).toBeGreaterThan(40)
  })

  it('finds nothing in the KD stand-in either (flows agree with C3 and C8)', () => {
    expect(findingIds(standin)).toEqual([])
    expect(unsafeScreens(standin)).toEqual([])
  })

  it('finds nothing in the published showcase of silo KA', () => {
    const data = showcase as unknown as Showcase
    expect(findingIds(data)).toEqual([])
    expect(unsafeScreens(data)).toEqual([])
  })

  it('has suppressed cells on the KG screens, so the tests above test something', () => {
    for (const s of ['S5', 'S7', 'S8'] as const) {
      const hidden = screenLines(standinKg)[s].flatMap((l) => [...l.parts, l.total]).filter((c) => c.state === 'suppressed')
      expect(hidden.length, s).toBeGreaterThan(0)
    }
  })
})

describe('shared figure ids', () => {
  it('links p2p to C3, the other channels to C8, and the exchanges of the week to C3 + C8', () => {
    const lines = flowLines(standinKg)
    const byName = new Map(lines.map((l) => [l.name, l]))
    expect(byName.get('flows p2p = C3')?.totalId).toBe('C3')
    expect(byName.get('flows partner channels = C8')?.totalId).toBe('C8')
    expect(byName.get('flows partner channels = C8')?.partIds).toEqual([
      'flows channel b2c',
      'flows channel b2b',
      'flows channel recycling_point',
    ])
    expect(byName.get('flows channels = C3 + C8')?.totalId).toBe('handed')
    expect(byName.get('flows week 2026-11-30')?.totalId).toBe('handed')
    expect(byName.get('flows week 2026-11-23')?.partIds).toEqual(['previous C3', 'previous C8'])
  })

  it('uses the zone ids of S2 for the fly-tipping reports by ward, against the reports of the week', () => {
    const [line] = flytippingLines(standinKg)
    expect(line?.partIds?.[0]).toBe('zone 0 flytipping_reports')
    expect(line?.partIds?.at(-1)).toBe('zone unknown flytipping_reports')
    expect(line?.totalId).toBe('flytipping reports')
  })

  it('links the chain stages to C1, C3 + C8 and the reports of the week; never the council stage', () => {
    const totals = chainLines(standinKg).map((l) => [l.name, l.totalId])
    expect(totals).toEqual([
      ['chain offered', 'C1'],
      ['chain reused_or_recycled', 'handed'],
      ['chain flytipping_reports', 'flytipping reports'],
    ])
  })

  it('has one line of each measure of the zones on S7, against the figure of the council', () => {
    const totals = screenLines(standinKg).S7.map((l) => l.totalId)
    expect(totals).toEqual(expect.arrayContaining(['C1', 'handed', 'flytipping reports', 'flows channel recycling_point']))
  })
})

describe('screen guard of silo KG: leaks', () => {
  it('S5: a material row with one hidden cell and an exact total', () => {
    const data = changed((d) => {
      const row = d.flows.by_material[0]!
      row.by_channel = { p2p: cell.value(30), b2c: cell.suppressed(), b2b: cell.zero(), recycling_point: cell.zero() }
      row.total = cell.value(39)
    })
    expect(findingIds(data)).toContainEqual(['flows furniture b2c', 'pinned'])
    expect(screenIsUnsafe(data, 'S5')).toBe(true)
  })

  it('S5: p2p hidden while the overview shows C3', () => {
    const data = changed((d) => (d.flows.by_channel[0]!.exchanges = cell.suppressed()))
    expect(findingIds(data)).toContainEqual(['flows channel p2p', 'pinned'])
    expect(screenIsUnsafe(data, 'S5')).toBe(true)
  })

  it('S5: one partner channel hidden while C8 and the other channels are shown', () => {
    const data = changed((d) => (d.flows.by_channel[2]!.exchanges = cell.suppressed()))
    expect(findingIds(data)).toContainEqual(['flows channel b2b', 'pinned'])
    expect(screenIsUnsafe(data, 'S5')).toBe(true)
  })

  it('S7: one ward hidden in fly-tipping reports while the other wards and the week total are exact', () => {
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.flytipping_reports = cell.value(5)))
      d.zones.zones[0]!.measures.flytipping_reports = cell.suppressed()
      d.zones.unknown_area.flytipping_reports = cell.zero()
      d.flytipping.reports_by_zone.forEach((r, i) => (r.reports = d.zones.zones[i]!.measures.flytipping_reports))
      d.flytipping.trend.at(-1)!.reports = cell.value(38)
      d.chain.stages[3]!.cell = cell.value(38)
    })
    expect(findingIds(data)).toContainEqual(['zone 0 flytipping_reports', 'pinned'])
    expect(screenIsUnsafe(data, 'S7')).toBe(true)
    expect(screenIsUnsafe(data, 'S8')).toBe(true)
    // S2 shows no fly-tipping column of the zones.
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
  })

  it('S7: one ward hidden in recycling point use while the channel of flows is exact', () => {
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.recycling_point_use = cell.zero()))
      d.zones.zones[0]!.measures.recycling_point_use = cell.value(18)
      d.zones.zones[1]!.measures.recycling_point_use = cell.suppressed()
      d.zones.unknown_area.recycling_point_use = cell.zero()
    })
    expect(findingIds(data)).toContainEqual(['zone 1 recycling_point_use', 'pinned'])
    expect(screenIsUnsafe(data, 'S7')).toBe(true)
  })

  it('S7: the exchanges of the week pin a hidden ward of handovers, also when C8 is hidden', () => {
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(15)))
      d.zones.unknown_area.handed_over = cell.suppressed()
      d.overview.counts.C8 = cell.suppressed()
      // The unknown area listed 29: its 23 handovers agree with it (contract 1.3).
      d.zones.zones[0]!.measures.listed = cell.value(58)
      d.zones.unknown_area.listed = cell.value(29)
    })
    expect(findingIds(data)).toContainEqual(['zone unknown handed_over', 'pinned'])
    expect(screenIsUnsafe(data, 'S7')).toBe(true)
  })

  it('S8: a ward that fly-tipping and zones publish differently is inconsistent', () => {
    const data = changed((d) => (d.flytipping.reports_by_zone[0]!.reports = cell.value(99)))
    expect(findingIds(data)).toContainEqual(['zone 0 flytipping_reports', 'inconsistent'])
    expect(screenIsUnsafe(data, 'S8')).toBe(true)
  })

  it('S16: a hidden stage that repeats a shown count', () => {
    const data = changed((d) => (d.chain.stages[0]!.cell = cell.suppressed()))
    expect(findingIds(data)).toContainEqual(['chain offered', 'pinned'])
    expect(screenIsUnsafe(data, 'S16')).toBe(true)
  })

  it('S6: shows the overview counts, so a leak in them stops S6', () => {
    const data = changed((d) => {
      d.overview.counts.C6 = cell.suppressed()
      d.outcomes.total.outcomes.C6 = cell.suppressed()
    })
    expect(unsafeLineNames(data).has('overview outcomes')).toBe(true)
    expect(screenIsUnsafe(data, 'S6')).toBe(true)
  })

  it('S2 keeps its own rule: a zone column finding of S2 does not stop S2, but it stops S7', () => {
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
      d.zones.zones[0]!.measures.listed = cell.suppressed()
      d.zones.unknown_area.listed = cell.value(9)
    })
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
    expect(screenIsUnsafe(data, 'S7')).toBe(true)
  })
})
