/**
 * The shared data set: three councils, six weeks. It is made on the first
 * call, not when the module is imported.
 */
import type { ReportingEvent } from '@council/contracts'
import { generateEvents } from './events'
import { computeExpectedTotals, type ExpectedTotals } from './expected-totals'

/** The seed of the shared data set. */
export const DEFAULT_SEED = 20261130

/** Monday 7 December 2026, 00:00 in London: the cut-off of the last listing week. */
export const DEFAULT_CUTOFF_AT = '2026-12-07T00:00:00Z'

let events: ReportingEvent[] | undefined
let totals: ExpectedTotals | undefined

/** `generateEvents(DEFAULT_SEED)`. The same array on each call: do not change it. */
export function getDefaultEvents(): ReportingEvent[] {
  return (events ??= generateEvents(DEFAULT_SEED))
}

/** The raw counts C1 to C8 of the default events, for each council and week. */
export function getExpectedTotals(): ExpectedTotals {
  return (totals ??= computeExpectedTotals(getDefaultEvents(), { cutoffAt: DEFAULT_CUTOFF_AT }))
}
