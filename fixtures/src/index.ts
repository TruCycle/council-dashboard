/**
 * Synthetic data for every silo. No real resident, council or place.
 */
import { generateEvents } from './events'
import { computeExpectedTotals, type ExpectedTotals } from './expected-totals'

export * from './boundaries'
export * from './councils'
export * from './events'
export * from './expected-totals'
export { deriveSeed, mulberry32, type Rng } from './prng'
export * from './showcase'
export * from './uploads'

/** The seed of the shared data set. */
export const DEFAULT_SEED = 20261130

/** `generateEvents(DEFAULT_SEED)`: three councils, six weeks. */
export const defaultEvents = generateEvents(DEFAULT_SEED)

/** The raw counts C1 to C8 of `defaultEvents`, for each council and week. */
export const expectedTotals: ExpectedTotals = computeExpectedTotals(defaultEvents)
