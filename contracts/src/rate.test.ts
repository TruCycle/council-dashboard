// Review round 7, BLK-1: one exact percent rule for the builder and the web
// guard. Synthetic numbers only.
import { describe, expect, it } from 'vitest'
import * as contract from './index'
import { ratePercent } from './rate'

/**
 * Round half up of 100 n / d, by its definition with integers only:
 * p is the answer when p <= 100 n / d + 1/2 < p + 1, that is
 * 2 d p <= 200 n + d < 2 d p + 2 d. Every product here is below 2^53.
 */
function isRoundHalfUp(n: number, d: number, p: number): boolean {
  const twice = 200 * n + d
  return 2 * d * p <= twice && twice < 2 * d * p + 2 * d
}

describe('ratePercent', () => {
  it('is exported by the contract', () => {
    expect(contract.ratePercent).toBe(ratePercent)
  })

  it('rounds an exact half up, where floating point does not (BLK-1 pairs)', () => {
    const PAIRS: [number, number, number][] = [
      [23, 40, 58],
      [46, 80, 58],
      [69, 120, 58],
      [92, 160, 58],
      [29, 200, 15],
      [57, 200, 29],
      [113, 200, 57],
      [115, 200, 58],
    ]
    for (const [n, d, p] of PAIRS) expect(ratePercent(n, d), `${n}/${d}`).toBe(p)
    // The old builder formula gives 57 for 23/40: the reason for this rule.
    expect(Math.round((23 / 40) * 100)).toBe(57)
  })

  it('gives the plain answers', () => {
    expect(ratePercent(0, 1)).toBe(0)
    expect(ratePercent(1, 1)).toBe(100)
    expect(ratePercent(97, 372)).toBe(26)
    expect(ratePercent(5, 10)).toBe(50)
    expect(ratePercent(1, 200)).toBe(1) // 0.5 rounds up
    expect(ratePercent(1, 201)).toBe(0) // 0.4975... rounds down
    expect(ratePercent(3, 2)).toBe(150) // a numerator above the denominator is allowed
  })

  it('equals round half up of the exact share for every 0 <= n <= d <= 20000', () => {
    let bad = 0
    let checked = 0
    for (let d = 1; d <= 20_000; d++) {
      for (let n = 0; n <= d; n++) {
        if (!isRoundHalfUp(n, d, ratePercent(n, d))) bad++
        checked++
      }
    }
    expect(checked).toBe(200_030_000)
    expect(bad).toBe(0)
  }, 120_000)

  it('equals BigInt round half up on large counts', () => {
    const samples: [number, number][] = [
      [1_000_000_007, 2_000_000_014],
      [123_456_789, 987_654_321],
      [2 ** 40 + 1, 2 ** 41],
      [2 ** 44 + 7, 2 ** 45 + 3],
      [23 * 2 ** 40, 40 * 2 ** 40],
    ]
    for (const [n, d] of samples) {
      const expected = Number((200n * BigInt(n) + BigInt(d)) / (2n * BigInt(d)))
      expect(ratePercent(n, d), `${n}/${d}`).toBe(expected)
    }
  })

  const BAD: [string, number, number][] = [
    ['a zero denominator', 1, 0],
    ['a negative numerator', -1, 4],
    ['a negative denominator', 1, -4],
    ['a fraction', 1.5, 4],
    ['a fractional denominator', 1, 4.5],
    ['NaN', Number.NaN, 4],
    ['Infinity', 1, Number.POSITIVE_INFINITY],
    ['a numerator too large for exact sums', Number.MAX_SAFE_INTEGER, 1],
  ]

  it.each(BAD)('refuses %s', (_what, n, d) => {
    expect(() => ratePercent(n, d)).toThrow(RangeError)
  })
})
