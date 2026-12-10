import { auditLines, cell, findRecoverableCells, OUTCOME_COUNT_IDS } from '@council/contracts'
import type { Cell } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { allScreenLines, screenIsUnsafe, screenLines, unsafeLineNames, unsafeZoneColumns, zoneLines } from './guards'
import type { Showcase } from './showcase'
import { standin } from '../test/standin'

function changed(change: (data: Showcase) => void): Showcase {
  const copy = structuredClone(standin)
  change(copy)
  return copy
}

type Zone = Showcase['zones']['zones'][number]
type Row = Showcase['outcomes']['rows'][number]

function states(cells: Cell[]): string[] {
  return cells.map((c) => (c.state === 'value' ? String(c.value) : c.state))
}

describe('stand-in data', () => {
  it('has no line that gives away a suppressed figure, on any guarded screen', () => {
    const lines = allScreenLines(standin)
    expect(lines.length).toBeGreaterThan(15)
    expect(auditLines(lines)).toEqual([])
    expect(findRecoverableCells(lines)).toEqual([])
  })

  it('has suppressed cells in the zones and the outcomes, so the test above tests something', () => {
    const suppressed = allScreenLines(standin).flatMap((l) => l.parts).filter((p) => p.state === 'suppressed')
    expect(suppressed.length).toBeGreaterThan(3)
    expect(states(standin.zones.zones.map((z) => z.measures.listed))).toEqual(['78', '64', '58', '52', '47', '41', '36', '27'])
    expect(standin.zones.unknown_area.listed).toEqual(cell.value(9))
    expect(states(standin.outcomes.rows.map((r) => r.outcomes.C3))).toEqual(['52', 'suppressed', '14', 'suppressed', '16'])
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

describe('zone guard (S2)', () => {
  it('finds no unsafe column in the stand-in', () => {
    expect([...unsafeZoneColumns(standin)]).toEqual([])
  })

  it('finds the Listed column when one ward is suppressed against the exact council count', () => {
    const data = changed((d) => {
      // 7 wards of 50 and the unknown area of 9: ward 0 is 53 (it handed over 31).
      d.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
      ;(d.zones.zones[0] as Zone).measures.listed = cell.suppressed()
      d.zones.unknown_area.listed = cell.value(9)
    })
    expect([...unsafeZoneColumns(data)]).toEqual(['listed'])
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
  })

  it('finds the Listed column when two hidden wards have a small sum (the 1.1 leak)', () => {
    // 412 = 6 shown wards + 2 hidden wards + the unknown area: the hidden pair is 4.
    // Wards 0 and 1 handed over nothing (contract 1.3: handed over <= listed).
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.listed = cell.value(58)))
      ;(d.zones.zones[0] as Zone).measures.listed = cell.suppressed()
      ;(d.zones.zones[1] as Zone).measures.listed = cell.suppressed()
      d.zones.unknown_area.listed = cell.value(60)
      ;(d.zones.zones[0] as Zone).measures.handed_over = cell.zero()
      ;(d.zones.zones[1] as Zone).measures.handed_over = cell.zero()
      ;(d.zones.zones[0] as Zone).measures.recycling_point_use = cell.zero()
      ;(d.zones.zones[1] as Zone).measures.recycling_point_use = cell.zero()
      ;(d.zones.zones[2] as Zone).measures.handed_over = cell.value(22 + 30)
      ;(d.zones.zones[3] as Zone).measures.handed_over = cell.value(18 + 25)
      ;(d.zones.zones[2] as Zone).measures.recycling_point_use = cell.value(5 + 6 + 5)
    })
    const finding = auditLines(zoneLines(data)).map((f) => [f.id, f.reason])
    expect(finding).toEqual([
      ['zone 0 listed', 'below_k'],
      ['zone 1 listed', 'below_k'],
    ])
    expect([...unsafeZoneColumns(data)]).toEqual(['listed'])
  })

  it('finds the Handed over column against C3 + C8, with no figure for the sum', () => {
    // 8 wards of 15 and a hidden unknown area against C3 + C8 = 97 + 46.
    // The unknown area listed 29, so its 23 handovers agree with it.
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(15)))
      d.zones.unknown_area.handed_over = cell.suppressed()
      ;(d.zones.zones[0] as Zone).measures.listed = cell.value(58)
      d.zones.unknown_area.listed = cell.value(29)
    })
    expect(auditLines(zoneLines(data)).map((f) => [f.id, f.reason, f.lower])).toEqual([['zone unknown handed_over', 'pinned', 23]])
    expect([...unsafeZoneColumns(data)]).toEqual(['handed_over'])
  })

  it('does not pin the handovers when C8 is hidden, because the sum C3 + C8 is then not known', () => {
    const data = changed((d) => {
      d.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(15)))
      d.zones.unknown_area.handed_over = cell.suppressed()
      d.overview.counts.C8 = cell.suppressed()
    })
    expect(auditLines(zoneLines(data))).toEqual([])
  })

  it('uses two lines that share the total id "handed", with state no_figure', () => {
    const [, wards, counts] = zoneLines(standin)
    expect(wards?.totalId).toBe('handed')
    expect(counts?.totalId).toBe('handed')
    expect(wards?.total).toEqual(cell.noFigure())
    expect(counts?.total).toEqual(cell.noFigure())
    expect(counts?.parts).toEqual([standin.overview.counts.C3, standin.overview.counts.C8])
  })

  it('uses every ward of the data, not only the rows on the screen', () => {
    expect(zoneLines(standin)[0]?.parts.length).toBe(standin.zones.zones.length + 1)
  })
})

describe('screen guard (S2, S3, S4)', () => {
  it('finds no unsafe screen in the stand-in', () => {
    expect([...unsafeLineNames(standin)]).toEqual([])
    for (const s of ['S2', 'S3', 'S4'] as const) expect(screenIsUnsafe(standin, s), s).toBe(false)
  })

  it('has the outcomes, the funnel and both weeks on the screens that show them', () => {
    const names = (s: 'S2' | 'S3' | 'S4') => screenLines(standin)[s].map((l) => l.name)
    expect(names('S2')).toContain('overview outcomes')
    expect(names('S3')).toEqual(expect.arrayContaining(['outcomes row Mattresses', 'outcomes column C3', 'outcomes totals row']))
    expect(names('S4')).toEqual(expect.arrayContaining(['overview previous week', 'funnel C1', 'funnel C8']))
  })

  it('finds a complement that is shown in the outcomes (S3)', () => {
    // White goods C3 hides Mattresses C3 (4). Show it, and the C3 column pins 4.
    const data = changed((d) => ((d.outcomes.rows[1] as Row).outcomes.C3 = cell.value(11)))
    expect(auditLines(allScreenLines(data)).map((f) => [f.id, f.reason, f.lower])).toEqual([['outcomes 3 C3', 'pinned', 4]])
    expect(screenIsUnsafe(data, 'S3')).toBe(true)
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
    expect(screenIsUnsafe(data, 'S4')).toBe(false)
  })

  it('finds a small not-captured residual in a row of the outcomes (finding S2)', () => {
    // Other bulky: 51 listed, 16 + 24 + 6 shown, so C4 + C5 = 5. Show 8 partner handovers: C4 + C5 = 3.
    const data = changed((d) => ((d.outcomes.rows[4] as Row).outcomes.C8 = cell.value(8)))
    expect(states(Object.values((data.outcomes.rows[4] as Row).outcomes))).toEqual(['16', 'not_captured', 'not_captured', '24', '8'])
    const found = auditLines(screenLines(data).S3.filter((l) => l.name === 'outcomes row Other bulky'))
    expect(found.map((f) => [f.id, f.reason, f.upper])).toEqual([
      ['outcomes 4 C4', 'below_k', 3],
      ['outcomes 4 C5', 'below_k', 3],
    ])
    expect(findRecoverableCells(allScreenLines(data))).toContain('outcomes row Other bulky')
    expect(screenIsUnsafe(data, 'S3')).toBe(true)
  })

  it('finds a small residual of the week before (S4)', () => {
    const data = changed((d) => {
      if (!d.overview.previous_week) throw new Error('The stand-in has a week before')
      d.overview.previous_week.C6 = cell.value(96 + 79 - 2)
    })
    expect(screenIsUnsafe(data, 'S4')).toBe(true)
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
  })

  it('finds a funnel stage that shows a figure that the overview hides', () => {
    const data = changed((d) => {
      d.overview.counts.C8 = cell.suppressed()
      d.outcomes.total.outcomes.C8 = cell.suppressed()
    })
    expect(screenIsUnsafe(data, 'S4')).toBe(true)
  })
})
