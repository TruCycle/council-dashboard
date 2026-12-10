/**
 * Review 4 minor 2: the TruCycle cell of a council-data comparison has the
 * figure id of the same figure in the other files, so the audit sees it.
 * The builder writes no comparison today (`comparisons: []`); these tests
 * hold the ids for when it does, and the fail-closed rules.
 */
import { describe, expect, it } from 'vitest'
import { auditLines, cell, type Cell, type ComparisonFigure } from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT, getDefaultEvents } from '@council/fixtures'
import { buildSnapshot, figureCells, publishedFigures, publishedLines, type SnapshotFiles } from './build'
import { METHOD_V1_CAPTURED } from './reconcile'

const W = '2026-11-30'
const built = buildSnapshot(
  getDefaultEvents().filter((e) => e.council_id === 'council-a'),
  {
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
  },
)

function withComparison(trucycle: Cell, figure?: ComparisonFigure): SnapshotFiles {
  const files = structuredClone(built)
  files['council-data.json'].comparisons = [{ label: 'Side', trucycle, council: null, ...(figure ? { figure } : {}) }]
  return files
}
const idOf = (files: SnapshotFiles) => publishedFigures(files).find((f) => f.where.startsWith('council-data'))?.id

describe('council-data comparisons: figure ids (review 4 minor 2)', () => {
  it('the built files have no comparison', () => {
    expect(built['council-data.json'].comparisons).toEqual([])
  })

  it('a weekly figure has the id of the same figure in the other files', () => {
    const o = built['overview.json']
    expect(idOf(withComparison(o.counts.C1, 'listed'))).toBe(`C:C1@${W}`)
    expect(idOf(withComparison(o.rates.overall_handover.numerator, 'handed_over'))).toBe(`HO@${W}`)
    expect(idOf(withComparison(built['flytipping.json'].trend.at(-1)!.reports, 'flytipping_reports'))).toBe(`FT@${W}`)
  })

  it('a weekly figure that is not the same cell as in the other files fails closed', () => {
    expect(() => figureCells(withComparison(cell.value(7), 'flytipping_reports'))).toThrow(/two cells/)
  })

  it('a four-week figure is the sum of the four weeks of the other files', () => {
    const files = withComparison(cell.suppressed(), 'handed_over_4_weeks')
    expect(idOf(files)).toBe(`4w:handed_over@${W}`)
    const line = publishedLines(files).find((l) => l.totalId === `4w:handed_over@${W}`)
    expect(line?.partIds).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', W].map((w) => `HO@${w}`))
    expect(line?.relation).toBe('eq')
  })

  it('an exact four-week figure next to one hidden week gives the week away', () => {
    const files = structuredClone(built)
    const trend = files['flytipping.json'].trend
    // Weeks of 9, hidden, 12 and the week of the snapshot; the four weeks are 40.
    trend[0]!.reports = cell.value(9)
    trend[1]!.reports = cell.suppressed()
    trend[2]!.reports = cell.value(12)
    const week = trend[3]!.reports
    if (week.state !== 'value') throw new Error('The week of the snapshot must show its reports')
    files['council-data.json'].comparisons = [{ label: 'Reports', trucycle: cell.value(9 + 3 + 12 + week.value), council: null, figure: 'flytipping_reports_4_weeks' }]
    const lines = publishedLines(files).filter((l) => l.totalId === `4w:flytipping_reports@${W}`)
    expect(lines).toHaveLength(1)
    expect(auditLines(lines).map((f) => [f.id, f.reason, f.lower])).toEqual([['FT@2026-11-16', 'pinned', 3]])
  })

  it('a TruCycle cell with no figure id, or an unknown one, fails closed', () => {
    expect(() => publishedFigures(withComparison(cell.value(7)))).toThrow(/figure id/)
    expect(() => publishedFigures(withComparison(cell.value(7), 'tonnes' as ComparisonFigure))).toThrow(/figure id/)
    // No TruCycle figure: no id and no line.
    expect(idOf(withComparison(cell.noFigure()))).toBeNull()
  })
})
