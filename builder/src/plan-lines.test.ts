/**
 * Review 5 SF-B (mutants B02 to B05): the suppression plan and
 * `publishedLines` must have the same lines. `publishedLines` gives the lines
 * of an earlier week to the audit of a later week (context lines); the plan
 * gives the lines of the week itself. A relation that one of them drops is a
 * line that one audit does not see.
 * - Every line of `publishedLines` is a line of the plan (same figure ids and
 *   relation).
 * - Every relation ('le') and every category group line of the plan is a
 *   line of `publishedLines`.
 * - Both have C2 <= C1, C7 <= C1, the two ward relations of each ward and of
 *   the unknown area, and the partners <= b2c + b2b.
 */
import { describe, expect, it } from 'vitest'
import { COUNCILS, getDefaultEvents, weekStarts } from '@council/fixtures'
import { buildSnapshotWithReport, publishedLines, type BuildOptions } from './build'
import { METHOD_V1_CAPTURED } from './reconcile'
import { SuppressionError } from './suppress'
import { addDays, ukMidnightUtc } from './time'

type Sig = { parts: readonly (string | undefined)[]; total: string | undefined; relation?: string }
const sig = (l: Sig) => `${l.relation ?? 'eq'} ${[...l.parts].sort().join(' + ')} -> ${l.total}`

function options(councilId: string, week: string): BuildOptions {
  const cutoffAt = ukMidnightUtc(addDays(week, 7))
  return {
    councilId,
    weekStart: week,
    cutoffAt,
    publishedAt: cutoffAt,
    nextSnapshotAt: cutoffAt,
    revision: 1,
    methodVersion: 'v1',
    boundaryVersion: 'v1',
    councils: COUNCILS,
    captured: METHOD_V1_CAPTURED,
  }
}

describe('review 5 SF-B: the plan and publishedLines have the same lines', () => {
  const weeks = weekStarts().slice(-2)
  for (const council of COUNCILS) {
    for (const week of weeks) {
      it(`${council.id} ${week}`, () => {
        let built
        try {
          built = buildSnapshotWithReport(getDefaultEvents(), options(council.id, week))
        } catch (error) {
          if (error instanceof SuppressionError) return // fail closed: no snapshot, no lines
          throw error
        }
        const { files, report } = built
        const plan = report.planLines.map((l) => ({ ...l, partIds: l.parts }))
        const planSigs = new Set(plan.map((l) => sig({ parts: l.parts, total: l.total, relation: l.relation })))
        const published = publishedLines(files)
        const publishedSigs = new Set(published.map((l) => sig({ parts: l.partIds ?? [], total: l.totalId, relation: l.relation })))

        expect(published.filter((l) => !planSigs.has(sig({ parts: l.partIds ?? [], total: l.totalId, relation: l.relation }))).map((l) => l.name)).toEqual([])
        const mustPublish = plan.filter((l) => l.relation === 'le' || l.name.startsWith('group '))
        expect(mustPublish.filter((l) => !publishedSigs.has(sig({ parts: l.parts, total: l.total, relation: l.relation }))).map((l) => l.name)).toEqual([])

        // The relations of the dictionary are in both.
        const le = (lines: { relation?: string; name: string }[]) => lines.filter((l) => l.relation === 'le').map((l) => l.name)
        const wards = council.zones.length + 1
        for (const lines of [plan, published]) {
          expect(le(lines).filter((n) => /^C[27] <= C1 of /.test(n))).toHaveLength(2)
          expect(le(lines).filter((n) => /^ward .*: handed_over <= listed$/.test(n))).toHaveLength(wards)
          expect(le(lines).filter((n) => /^ward .*: recycling_point_use <= handed_over$/.test(n))).toHaveLength(wards)
          expect(le(lines).filter((n) => n === 'partners <= b2c + b2b')).toHaveLength(council.partners.length > 0 ? 1 : 0)
        }
        expect(plan.filter((l) => l.name.startsWith('group ')).length).toBeGreaterThan(0)
      }, 60_000)
    }
  }
})
