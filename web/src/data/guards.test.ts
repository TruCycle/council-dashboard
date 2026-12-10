import { cell, findRecoverableCells, OUTCOME_COUNT_IDS } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { showcaseLines, unsafeZoneColumns, zoneLines } from './guards'
import type { Showcase } from './showcase'
import { standin } from '../test/standin'

function withZones(change: (data: Showcase) => void): Showcase {
  const copy = structuredClone(standin)
  change(copy)
  return copy
}

describe('stand-in data', () => {
  it('has no line that gives away a suppressed figure', () => {
    const lines = showcaseLines(standin)
    expect(lines.length).toBeGreaterThan(10)
    expect(findRecoverableCells(lines)).toEqual([])
  })

  it('has suppressed cells, so the test above tests something', () => {
    const suppressed = showcaseLines(standin).flatMap((l) => l.parts).filter((p) => p.state === 'suppressed')
    expect(suppressed.length).toBeGreaterThan(3)
  })

  it('agrees with itself: the overview and the outcome totals are the same cells', () => {
    expect(standin.outcomes.total.listed).toEqual(standin.overview.counts.C1)
    for (const id of OUTCOME_COUNT_IDS) expect(standin.outcomes.total.outcomes[id]).toEqual(standin.overview.counts[id])
    expect(standin.funnel.stages[0]).toEqual({ count_id: 'C1', cell: standin.overview.counts.C1 })
    expect(standin.flytipping.reports_by_zone.map((z) => z.reports)).toEqual(
      standin.zones.zones.map((z) => z.measures.flytipping_reports),
    )
  })

  it('uses invented two-word zone names and council A ward codes', () => {
    expect(standin.zones.zones.length).toBeGreaterThan(6)
    for (const zone of standin.zones.zones) {
      expect(zone.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/)
      expect(zone.name).not.toMatch(/\b(North|South|East|West|Central|Riverside)\b/)
      expect(zone.zone_code).toMatch(/^a-w\d{2}$/)
    }
  })
})

describe('zone guard', () => {
  it('finds no unsafe column in the stand-in', () => {
    expect([...unsafeZoneColumns(standin)]).toEqual([])
  })

  it('finds the Listed column when one ward is suppressed against the exact council count', () => {
    const data = withZones((d) => {
      d.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
      ;(d.zones.zones[0] as Showcase['zones']['zones'][number]).measures.listed = cell.suppressed()
      d.zones.unknown_area.listed = cell.zero()
    })
    expect([...unsafeZoneColumns(data)]).toEqual(['listed'])
  })

  it('finds the Handed over column when both handover counts are exact', () => {
    const data = withZones((d) => {
      d.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(20)))
      d.zones.unknown_area.handed_over = cell.suppressed()
    })
    expect([...unsafeZoneColumns(data)]).toEqual(['handed_over'])
  })

  it('skips the Handed over line when a handover count is not exact', () => {
    const data = withZones((d) => {
      d.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(20)))
      d.zones.unknown_area.handed_over = cell.suppressed()
      d.overview.counts.C8 = cell.suppressed()
    })
    expect(zoneLines(data).map((l) => l.name)).toEqual(['zones listed'])
    expect([...unsafeZoneColumns(data)]).toEqual([])
  })

  it('uses every ward of the data, not only the rows on the screen', () => {
    expect(zoneLines(standin)[0]?.parts.length).toBe(standin.zones.zones.length + 1)
  })
})
