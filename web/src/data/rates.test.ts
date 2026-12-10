// Review round 3, SF-2: the percent of a rate is checked against its parts.
import { cell } from '@council/contracts'
import type { Cell, Rate } from '@council/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { serveSnapshot } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import type { Showcase } from './showcase'
import { loadShowcase } from './source'

afterEach(() => {
  vi.restoreAllMocks()
})

const RATES = ['pass', 'peer_handover', 'overall_handover'] as const

function withRate(name: (typeof RATES)[number], rate: unknown): Showcase {
  const copy = structuredClone(standin)
  ;(copy.overview.rates as Record<string, unknown>)[name] = rate
  return copy
}

const r = (numerator: Cell, denominator: Cell, percent: unknown) => ({ numerator, denominator, percent }) as unknown as Rate

describe('SF-2: overview rates', () => {
  const BAD: [string, unknown][] = [
    ['a suppressed numerator with percent 1', r(cell.suppressed(), cell.value(372), 1)],
    ['a string percent', r(cell.value(97), cell.value(372), '26')],
    ['a percent that is not the rounded share', r(cell.value(97), cell.value(372), 30)],
    ['a percent with a not-captured numerator', r(cell.notCaptured(), cell.value(372), 0)],
    ['a percent with a partial-total denominator', r(cell.value(97), cell.partialTotal(372), 26)],
    ['a percent with a zero denominator', r(cell.zero(), cell.zero(), 0)],
    ['a percent of zero with a suppressed numerator', r(cell.suppressed(), cell.value(372), 0)],
    ['a missing percent', { numerator: cell.value(97), denominator: cell.value(372) }],
    ['a boolean percent (NaN cannot travel in JSON: it becomes null)', r(cell.value(97), cell.value(372), true)],
    ['a numerator that is not a cell', r({ state: 'value' } as Cell, cell.value(372), null)],
    ['no rate', undefined],
  ]

  for (const name of RATES) {
    it.each(BAD)(`${name}: refuses %s`, async (_what, rate) => {
      serveSnapshot(withRate(name, rate))
      await expect(loadShowcase()).rejects.toThrow(/overview\.json/)
    })
  }

  const GOOD: [string, Rate][] = [
    ['two values and the rounded share', r(cell.value(97), cell.value(372), 26)],
    ['two values and an exact share', r(cell.value(5), cell.value(10), 50)],
    ['a suppressed numerator and no percent', r(cell.suppressed(), cell.value(372), null)],
    ['a not-captured numerator and no percent', r(cell.notCaptured(), cell.value(372), null)],
    ['a zero numerator and no percent (the builder)', r(cell.zero(), cell.value(372), null)],
    ['a zero numerator and percent 0 (the fixtures)', r(cell.zero(), cell.value(372), 0)],
    ['two values and no percent', r(cell.value(97), cell.value(372), null)],
  ]

  it.each(GOOD)('accepts %s', async (_what, rate) => {
    serveSnapshot(withRate('peer_handover', rate))
    await expect(loadShowcase()).resolves.toBeTruthy()
  })
})
