// Review round 7, BLK-1: the builder and the web guard compute a percent with
// the same exact rule, so a correct snapshot is never refused. Synthetic data
// only: the published showcase of the fixtures.
import { cell, ratePercent, SUPPRESSION_K, type Rate } from '@council/contracts'
import { showcase } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { assertSnapshot, COUNCIL_FILES, SNAPSHOT_KEYS, type CouncilFile } from '../../web/src/data/assertSnapshot'
import type { Showcase } from '../../web/src/data/showcase'
import { rate } from './build'

const published = showcase as Showcase

function check(data: Showcase): Showcase {
  const files = Object.fromEntries(COUNCIL_FILES.map((f) => [f, structuredClone(data[SNAPSHOT_KEYS[f]])])) as Record<CouncilFile, unknown>
  return assertSnapshot(data.manifest.snapshot_id, files)
}

/** The showcase with the builder rate n / d in the first ranked ward. */
function inLeaderboard(r: Rate, n: number, d: number): Showcase {
  const copy = structuredClone(published)
  const row = copy.leaderboard.zones[0]
  if (!row) throw new Error('The showcase has no ranked ward')
  row.measures = { listed: cell.value(d), handed_over: cell.value(n) }
  row.handover_rate = r
  return copy
}

/** The showcase with the builder rate n / d as the overall handover rate. */
function inOverview(r: Rate): Showcase {
  const copy = structuredClone(published)
  copy.overview.rates.overall_handover = r
  return copy
}

/** Pairs n / d where the two old float formulas gave different answers. */
function oldDisagreements(maxD: number): [number, number][] {
  const out: [number, number][] = []
  for (let d = SUPPRESSION_K; d <= maxD; d++) {
    for (let n = SUPPRESSION_K; n <= d; n++) {
      if (Math.round((n / d) * 100) !== Math.round((100 * n) / d)) out.push([n, d])
    }
  }
  return out
}

describe('BLK-1: builder percents pass the web guard', () => {
  it.each([
    [23, 40, 58],
    [29, 200, 15],
    [57, 200, 29],
  ])('builder rate %i/%i (percent %i) passes assertSnapshot in leaderboard.json and overview.json', (n, d, p) => {
    const r = rate(cell.value(n), cell.value(d))
    expect(r.percent).toBe(p)
    expect(check(inLeaderboard(r, n, d)).leaderboard.zones[0]?.handover_rate.percent).toBe(p)
    expect(check(inOverview(r)).overview.rates.overall_handover.percent).toBe(p)
  })

  it('builder rate equals ratePercent (the rule of the guard) for every 0 <= n <= d <= 2000', () => {
    let bad = 0
    for (let d = 1; d <= 2000; d++) {
      const denominator = cell.value(d)
      for (let n = 0; n <= d; n++) {
        if (rate(cell.value(n), denominator).percent !== ratePercent(n, d)) bad++
      }
    }
    expect(bad).toBe(0)
  })

  it('every pair d <= 2000 where the old formulas disagreed passes assertSnapshot', () => {
    const pairs = oldDisagreements(2000)
    expect(pairs.length).toBeGreaterThan(10)
    const refused: string[] = []
    for (const [n, d] of pairs) {
      const r = rate(cell.value(n), cell.value(d))
      try {
        check(inLeaderboard(r, n, d))
        check(inOverview(r))
      } catch {
        refused.push(`${n}/${d}`)
      }
    }
    expect(refused).toEqual([])
  }, 60_000)

  it('a percent one away from the builder percent is still refused', () => {
    const r = rate(cell.value(23), cell.value(40))
    for (const wrong of [57, 59]) {
      expect(() => check(inLeaderboard({ ...r, percent: wrong }, 23, 40))).toThrow(/rounded share/)
      expect(() => check(inOverview({ ...r, percent: wrong }))).toThrow(/rounded share/)
    }
  })
})
