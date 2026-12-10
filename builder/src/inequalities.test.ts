/**
 * Review 4 BLK-1: a reader knows inequalities from the published meanings
 * (metric dictionary), and the audit must use them.
 * - In each ward and in "Area not known": handed_over <= listed, and
 *   recycling_point_use <= handed_over (both are by the ward of the listing,
 *   and a recycling point handover is a handover).
 * - The partners together handed over b2c + b2b or less.
 * - C2 <= C1 and C7 <= C1 (stages of listed items).
 *
 * The lines here are made from the published files alone, with the reader's
 * own ids (not the builder's). The check is `auditLines` of the contract.
 * Repro A and Repro B are the cases of the review; the random part builds
 * other generated data sets (seeds) and audits each snapshot alone and all
 * snapshots of a council together.
 */
import { describe, expect, it } from 'vitest'
import { auditLines } from '@council/contracts'
import { COUNCILS } from '@council/fixtures'
import { auditCouncil, buildWeeks, readerLines, snapshotsOf, summary } from './testing/reader'

describe('review 4 BLK-1: the reader lines see the inequalities', () => {
  it('Repro A: seed 4242, council-b, 2026-11-09 publishes no listed ward that is bounded below k', async () => {
    const { out } = await buildWeeks(4242, ['council-b'], '2026-11-09')
    const files = snapshotsOf(out, 'council-b').find((f) => f['manifest.json'].week_start === '2026-11-09')
    expect(files, 'the week is published').toBeDefined()
    expect(auditLines(readerLines(files!)).map(summary)).toEqual([])
    expect(auditCouncil(out, 'council-b').findings).toEqual([])
  }, 120_000)

  it('Repro B: seed 512, council-b, 2026-11-02 publishes no ward that is bounded below k', async () => {
    const { out } = await buildWeeks(512, ['council-b'], '2026-11-02')
    const files = snapshotsOf(out, 'council-b').find((f) => f['manifest.json'].week_start === '2026-11-02')
    expect(files, 'the week is published').toBeDefined()
    expect(auditLines(readerLines(files!)).map(summary)).toEqual([])
    expect(auditCouncil(out, 'council-b').findings).toEqual([])
  }, 120_000)
})

/**
 * Random data sets. The seeds are drawn from the clock unless
 * COUNCIL_FUZZ_SEEDS gives them (a comma list), so each run covers new data;
 * a failure names its seed. COUNCIL_FUZZ_COUNT sets how many (default 2).
 */
function fuzzSeeds(): number[] {
  const given = process.env.COUNCIL_FUZZ_SEEDS
  if (given) return given.split(',').map((s) => Number(s.trim()))
  const count = Number(process.env.COUNCIL_FUZZ_COUNT ?? 2)
  const base = Date.now() % 1_000_000
  return Array.from({ length: count }, (_, i) => (base * 7919 + i * 104_729) % 1_000_003)
}

describe('review 4 BLK-1: random generated data sets', () => {
  for (const seed of fuzzSeeds()) {
    it(`seed ${seed}: every published snapshot passes the reader audit, alone and with every other week`, async () => {
      const { out } = await buildWeeks(seed, COUNCILS.map((c) => c.id))
      let snapshots = 0
      for (const c of COUNCILS) {
        const r = auditCouncil(out, c.id)
        snapshots += r.snapshots
        expect(r.findings, `seed ${seed} ${c.id}`).toEqual([])
      }
      // Most weeks are published: the test is not empty.
      expect(snapshots, `seed ${seed}`).toBeGreaterThan(COUNCILS.length * 3)
    }, 240_000)
  }
})
