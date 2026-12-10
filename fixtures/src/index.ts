/**
 * Synthetic data for every silo. No real resident, council or place.
 *
 * This entry holds the three councils. A browser bundle of one council
 * imports `@council/fixtures/showcase`, never this file.
 */
export * from './boundaries'
export * from './councils'
export * from './default-dataset'
export * from './edge-events'
export * from './events'
export * from './expected-totals'
export { deriveSeed, mulberry32, type Rng } from './prng'
export * from './showcase'
export * from './uploads'
