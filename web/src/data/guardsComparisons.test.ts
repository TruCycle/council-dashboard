// Review 4 minor 2: the TruCycle cell of a council-data comparison has the
// figure id of the same figure in the other files (contract 1.3
// `comparisons[].figure`), and the screen guard audits it (S9).
// Synthetic data only: the showcase of silo KA and the stand-in of silo KG.
import { auditLines, cell, COMPARISON_FIGURES } from '@council/contracts'
import { showcase, showcaseFiles } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { standinKg } from '../test/standinKg'
import { assertSnapshot, COUNCIL_FILES, SNAPSHOT_KEYS, SnapshotError, type CouncilFile } from './assertSnapshot'
import { allScreenLines, comparisonLines, screenIsUnsafe } from './guards'
import type { Showcase } from './showcase'

const published = showcase as unknown as Showcase
type Comparison = Showcase['councilData']['comparisons'][number]

function withComparisons(comparisons: Comparison[], from: Showcase = standinKg): Showcase {
  const copy = structuredClone(from)
  copy.councilData.comparisons = comparisons
  return copy
}
const files = (data: Showcase) => Object.fromEntries(COUNCIL_FILES.map((f) => [f, structuredClone(data[SNAPSHOT_KEYS[f]])])) as Record<CouncilFile, unknown>

describe('comparisons: figure ids (contract 1.3)', () => {
  it('the showcase gives each TruCycle cell its figure', () => {
    const shown = published.councilData.comparisons.filter((c) => c.trucycle.state !== 'no_figure')
    expect(shown.length).toBeGreaterThan(0)
    for (const c of shown) expect(COMPARISON_FIGURES, c.label).toContain(c.figure)
    expect(comparisonLines(published).length).toBe(shown.length)
  })

  it('the showcase passes the guard with its comparisons, on S9 and every other screen', () => {
    expect(auditLines(allScreenLines(published))).toEqual([])
    expect(screenIsUnsafe(published, 'S9')).toBe(false)
  })

  it('links a weekly comparison to the figure of the week, and a four-week one to the weeks', () => {
    const data = withComparisons([
      { label: 'Listed', trucycle: standinKg.overview.counts.C1, council: null, figure: 'listed' },
      { label: 'Handed over, four weeks', trucycle: cell.suppressed(), council: null, figure: 'handed_over_4_weeks' },
    ])
    const [week, four] = comparisonLines(data)
    expect(week?.partIds).toEqual(['comparison Listed'])
    expect(week?.totalId).toBe('C1')
    expect(four?.partIds).toEqual(['flows week 2026-11-09', 'flows week 2026-11-16', 'flows week 2026-11-23', 'flows week 2026-11-30'])
    expect(four?.totalId).toBe('comparison Handed over, four weeks')
    expect(screenIsUnsafe(data, 'S9')).toBe(false)
  })
})

describe('comparisons: leaks and bad files give the error card on S9', () => {
  it('the review repro: a comparison of value 7 that is not the figure of the week', () => {
    const fts = standinKg.flytipping.trend.at(-1)!.reports
    expect(fts.state).toBe('value')
    const data = withComparisons([{ label: 'Fly-tipping reports', trucycle: cell.value(7), council: null, figure: 'flytipping_reports' }])
    expect(screenIsUnsafe(data, 'S9')).toBe(true)
  })

  it('a hidden comparison that repeats a shown figure is pinned', () => {
    const data = withComparisons([{ label: 'Listed', trucycle: cell.suppressed(), council: null, figure: 'listed' }])
    expect(auditLines(allScreenLines(data)).map((f) => [f.id, f.reason])).toEqual([['comparison Listed', 'pinned']])
    expect(screenIsUnsafe(data, 'S9')).toBe(true)
  })

  it('an exact four-week figure next to one hidden week gives the week away (showcase)', () => {
    const data = structuredClone(published)
    const row = data.councilData.comparisons.find((c) => c.figure === 'flytipping_reports_4_weeks')!
    expect(data.flytipping.trend.some((t) => t.reports.state === 'suppressed')).toBe(true)
    row.trucycle = cell.value(98)
    expect(screenIsUnsafe(data, 'S9')).toBe(true)
  })

  it('a TruCycle cell with no figure id is a bad file', () => {
    const data = withComparisons([{ label: 'Something', trucycle: cell.value(7), council: null }])
    expect(() => assertSnapshot(data.manifest.snapshot_id, files(data))).toThrow(SnapshotError)
    const unknown = withComparisons([{ label: 'Something', trucycle: cell.value(7), council: null, figure: 'tonnes' as never }])
    expect(() => assertSnapshot(unknown.manifest.snapshot_id, files(unknown))).toThrow(SnapshotError)
  })

  it('a comparison with no TruCycle figure needs no id', () => {
    const published = showcaseFiles as unknown as Record<CouncilFile, unknown>
    expect(() => assertSnapshot((published['manifest.json'] as { snapshot_id: string }).snapshot_id, published)).not.toThrow()
  })
})
