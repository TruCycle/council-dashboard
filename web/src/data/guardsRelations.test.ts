// Contract 1.3 in the screen guard (review 4 BLK-1 and minor 1).
// - Relations that a reader knows from the metric dictionary: in each ward,
//   handed over <= listed and recycling point use <= handed over; C2 and C7
//   are C1 or less; the partners handed over b2c + b2b or less.
// - Published figures that disagree give the load error card, never a number.
// Synthetic data only: the stand-in of silo KG and the showcase of silo KA.
import { auditLines, cell } from '@council/contracts'
import { showcase } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { standinKg } from '../test/standinKg'
import { allScreenLines, screenIsUnsafe, unsafeLineNames, unsafeZoneColumns, type GuardedScreen } from './guards'
import type { Showcase } from './showcase'

const ALL: GuardedScreen[] = ['S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S16', 'S17']

function changed(change: (data: Showcase) => void, from: Showcase = standinKg): Showcase {
  const copy = structuredClone(from)
  change(copy)
  return copy
}

type Measures = Showcase['zones']['zones'][number]['measures']
const ward = (d: Showcase, i: number): Measures => d.zones.zones[i]!.measures
const findings = (data: Showcase) => auditLines(allScreenLines(data)).map((f) => [f.id, f.reason, f.lower, f.upper])
const unsafeScreens = (data: Showcase) => ALL.filter((s) => screenIsUnsafe(data, s))

/**
 * Repro A of review 4 on the stand-in. C1 = 412 and C3 + C8 = 143.
 * - Listed: wards 0 to 5 show 402, so wards 6 and 7 and the unknown area hide 10.
 * - Handed over: wards 0 to 5 show 136 and ward 6 is 0, so ward 7 and the
 *   unknown area hide 7.
 * - Handed over <= listed in wards 7 and unknown: their listed is 7 or more,
 *   so listed of ward 6 is 3 or less. Without the relation it is 1 to 8.
 */
const reproA = changed((d) => {
  ward(d, 0).listed = cell.value(140)
  ward(d, 0).handed_over = cell.value(42)
  for (const i of [6, 7]) ward(d, i).listed = cell.suppressed()
  d.zones.unknown_area.listed = cell.suppressed()
  ward(d, 6).handed_over = cell.zero()
})

describe('screen guard: relations of the dictionary (contract 1.3)', () => {
  it('finds nothing in the stand-in and in the showcase', () => {
    expect(findings(standinKg)).toEqual([])
    expect(findings(showcase as unknown as Showcase)).toEqual([])
  })

  it('has a relation line for each ward, the unknown area, C2, C7 and the week before', () => {
    const le = allScreenLines(standinKg).filter((l) => l.relation === 'le').map((l) => l.name)
    const wards = standinKg.zones.zones.length + 1
    expect(le.filter((n) => n.endsWith('handed_over <= listed'))).toHaveLength(wards)
    expect(le.filter((n) => n.endsWith('recycling_point_use <= handed_over'))).toHaveLength(wards)
    expect(le).toEqual(expect.arrayContaining(['C2 <= C1', 'C7 <= C1', 'previous C2 <= C1', 'previous C7 <= C1']))
  })

  it('Repro A: listed of a ward is bounded below k by handed over <= listed', () => {
    expect(findings(reproA)).toEqual([['zone 6 listed', 'below_k', 1, 3]])
    // S2 hides the Listed column only; the screens that show every ward stop.
    expect([...unsafeZoneColumns(reproA)]).toEqual(['listed'])
    expect(unsafeScreens(reproA)).toEqual(['S7', 'S17'])
  })

  it('a partner is bounded by b2c + b2b, also when the partners do not add up to it', () => {
    const data = changed((d) => {
      // b2c + b2b = 16 + 7 = 23. Partners: 10 and 9 shown, one hidden: 4 or less.
      // As an equality (before 1.3) it was pinned at 4.
      const row = (label: string, c: ReturnType<typeof cell.value>) => ({
        rank: 1,
        label,
        measures: { listed: cell.noFigure(), handed_over: c },
        handover_rate: { numerator: c, denominator: cell.noFigure(), percent: null },
      })
      d.leaderboard.partners = [row('Partner Alpha', cell.value(10)), row('Partner Beta', cell.value(9)), row('Partner Gamma', cell.suppressed())]
    })
    expect(findings(data)).toEqual([['partner Partner Gamma', 'below_k', 1, 4]])
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })

  it('partners that hand over less than b2c + b2b are not an error', () => {
    const data = changed((d) => {
      const row = (label: string, v: number) => ({
        rank: 1,
        label,
        measures: { listed: cell.noFigure(), handed_over: cell.value(v) },
        handover_rate: { numerator: cell.value(v), denominator: cell.noFigure(), percent: null },
      })
      d.leaderboard.partners = [row('Partner Alpha', 9), row('Partner Beta', 6)]
    })
    expect(findings(data)).toEqual([])
    expect(unsafeScreens(data)).toEqual([])
  })
})

describe('screen guard: published figures that disagree (review 4 minor 1)', () => {
  it('S16: chain offered 999 next to C1 412 gives the error card', () => {
    const data = changed((d) => (d.chain.stages[0]!.cell = cell.value(999)))
    expect(unsafeLineNames(data).has('chain offered')).toBe(true)
    expect(screenIsUnsafe(data, 'S16')).toBe(true)
  })

  it('a ward that hands over more than it listed gives the error card on S2, S7 and S17', () => {
    const data = changed((d) => {
      ward(d, 1).listed = cell.value(30)
      ward(d, 0).listed = cell.value(78 + 34)
      ward(d, 1).handed_over = cell.value(31)
      ward(d, 0).handed_over = cell.value(24)
    })
    expect(unsafeLineNames(data).has('ward 1 handed_over <= listed')).toBe(true)
    // Not a column of S2: the file is wrong, so S2 shows no figure.
    expect(unsafeScreens(data)).toEqual(expect.arrayContaining(['S2', 'S7', 'S17']))
  })

  it('a recycling point use above the handovers of its ward gives the error card on S7', () => {
    const data = changed((d) => {
      // Ward 6 handed over 11. The channel (23) stays the sum of the wards.
      for (const i of [0, 2, 5]) ward(d, i).recycling_point_use = cell.zero()
      ward(d, 1).recycling_point_use = cell.value(8)
      ward(d, 6).recycling_point_use = cell.value(15)
    })
    expect(unsafeLineNames(data).has('ward 6 recycling_point_use <= handed_over')).toBe(true)
    expect(screenIsUnsafe(data, 'S7')).toBe(true)
  })

  it('C7 above C1 gives the error card on the overview screens', () => {
    const data = changed((d) => (d.overview.counts.C7 = cell.value(413)))
    expect(unsafeLineNames(data).has('C7 <= C1')).toBe(true)
    expect(unsafeScreens(data)).toEqual(expect.arrayContaining(['S2', 'S4', 'S6']))
  })
})
