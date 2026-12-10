/**
 * Review 4 SF-4 (a): a partial_total ("22+") is published only when the
 * shown parts are k or more. Two checks: the cell rule of the plan
 * (`hiddenTotalCell`) and the last check of what leaves the builder
 * (`assertPublishable`).
 */
import { describe, expect, it } from 'vitest'
import { cell, SUPPRESSION_K } from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT, getDefaultEvents } from '@council/fixtures'
import { assertPublishable, buildSnapshot, type SnapshotFiles } from './build'
import { METHOD_V1_CAPTURED } from './reconcile'
import { hiddenTotalCell } from './suppress'

const k = SUPPRESSION_K

describe('hiddenTotalCell', () => {
  it('gives partial_total only when the shown parts are k or more', () => {
    expect(hiddenTotalCell(0, k)).toEqual(cell.suppressed())
    expect(hiddenTotalCell(1, k)).toEqual(cell.suppressed())
    expect(hiddenTotalCell(k - 1, k)).toEqual(cell.suppressed())
    expect(hiddenTotalCell(k, k)).toEqual(cell.partialTotal(k))
    expect(hiddenTotalCell(22, k)).toEqual(cell.partialTotal(22))
    expect(hiddenTotalCell(7, 10)).toEqual(cell.suppressed())
  })
})

describe('assertPublishable: partial_total', () => {
  const council = COUNCILS.find((c) => c.id === 'council-a')!
  const files = buildSnapshot(
    getDefaultEvents().filter((e) => e.council_id === 'council-a'),
    {
      councilId: 'council-a',
      weekStart: '2026-11-30',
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
  const withChain = (c: unknown): SnapshotFiles => {
    const copy = structuredClone(files)
    ;(copy['chain.json'].stages[0] as { cell: unknown }).cell = c
    return copy
  }

  it('passes the built files and a partial_total of k or more', () => {
    expect(() => assertPublishable(files, k, council, COUNCILS)).not.toThrow()
    expect(() => assertPublishable(withChain(cell.partialTotal(k)), k, council, COUNCILS)).not.toThrow()
  })

  it('refuses a partial_total whose shown parts are below k, or not a whole number', () => {
    for (const atLeast of [1, k - 1, 0, -3, 5.5, Number.NaN]) {
      expect(() => assertPublishable(withChain({ state: 'partial_total', at_least: atLeast }), k, council, COUNCILS), String(atLeast)).toThrow(/below k/)
    }
    expect(() => assertPublishable(withChain({ state: 'partial_total' }), k, council, COUNCILS)).toThrow(/below k/)
  })
})
