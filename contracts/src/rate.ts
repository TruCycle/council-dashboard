/**
 * The whole-number percent of a rate (review round 7, BLK-1). The builder
 * writes it and the web guard checks it with this one function, so the two
 * cannot round differently.
 *
 * The answer is 100 n / d rounded half up, computed exactly with integers:
 * floor((200 n + d) / (2 d)). Floating point is not used for the share, so an
 * exact half (23 / 40 = 57.5 %) always rounds up.
 *
 * n and d are counts: whole numbers, n >= 0 and d >= 1. n may be larger than
 * d. A RangeError is thrown for any other input, or when 200 n + d is too
 * large to add exactly.
 *
 * This file uses no network, no file system and no runtime API.
 */
export function ratePercent(n: number, d: number): number {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`A rate numerator must be a whole count: ${n}`)
  if (!Number.isSafeInteger(d) || d < 1) throw new RangeError(`A rate denominator must be a whole count of 1 or more: ${d}`)
  const top = 200 * n + d
  const bottom = 2 * d
  if (!Number.isSafeInteger(top) || !Number.isSafeInteger(bottom)) throw new RangeError(`A rate is too large to compute exactly: ${n}/${d}`)
  // The remainder of two safe integers is exact, so the quotient is exact too.
  return (top - (top % bottom)) / bottom
}
