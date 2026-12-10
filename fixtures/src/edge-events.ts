/**
 * A small set of hard cases for the builder, with totals reasoned by hand.
 * The weeks are in UK summer time: Monday 00:00 in London is Sunday 23:00 UTC.
 *
 * Rules (the same as in `expected-totals.ts`): an event counts when it
 * occurred at or before the cut-off; an event id counts once; an item is the
 * pair of council and item id; the week is the Europe/London week of the
 * listing.
 */
import type { ReportingEvent } from '@council/contracts'
import type { ExpectedTotals } from './expected-totals'

/** Monday 20 July 2026, 00:00 in London. Pass it as `cutoffAt`. */
export const EDGE_CUTOFF_AT = '2026-07-19T23:00:00Z'

type Extra = Partial<Pick<ReportingEvent, 'zone_code' | 'channel' | 'partner_route' | 'partner_org_id' | 'actor_class'>>

function event(
  event_id: string,
  council_id: string,
  type: ReportingEvent['type'],
  item_id: string,
  occurred_at: string,
  extra: Extra = {},
): ReportingEvent {
  const zone_code = council_id === 'council-a' ? 'a-w01' : 'b-w01'
  return { event_id, type, occurred_at, council_id, zone_code, item_id, actor_class: 'resident', ...extra }
}

const A = 'council-a'
const B = 'council-b'

export const edgeEvents: ReportingEvent[] = [
  // Item x2 of council-a. Listed on Sunday 5 July at 23:30 in London (22:30
  // UTC): the week of Monday 29 June. Its handover is in the next week, before
  // the cut-off, so it counts for the listing week. Outcome: C3.
  event('edge-01', A, 'item.listed', 'x2', '2026-07-05T22:30:00Z'),
  event('edge-02', A, 'handover.recorded', 'x2', '2026-07-07T12:00:00Z', { channel: 'p2p', partner_route: false }),

  // Item x1 of council-a. Listed on Sunday 5 July at 23:30 UTC. That is Monday
  // 6 July at 00:30 in London: the week of Monday 6 July, not of 29 June.
  // It passed the check and was matched. Its partner handover is after the
  // cut-off, so it is ignored. Outcome: C6 (still open), with C2 and C7.
  event('edge-03', A, 'item.listed', 'x1', '2026-07-05T23:30:00Z'),
  event('edge-04', A, 'item.check_passed', 'x1', '2026-07-06T08:00:00Z'),
  event('edge-05', A, 'item.matched', 'x1', '2026-07-07T09:00:00Z'),
  event('edge-06', A, 'handover.recorded', 'x1', '2026-07-21T10:00:00Z', {
    channel: 'b2c',
    partner_route: true,
    partner_org_id: 'org-a-01',
    actor_class: 'partner',
  }),

  // Item x3 of council-a, with no area. Its listing and its withdrawal are
  // each delivered twice with the same event id: each counts once.
  // Week of Monday 13 July. Outcome: C5.
  event('edge-07', A, 'item.listed', 'x3', '2026-07-14T09:00:00Z', { zone_code: null }),
  event('edge-07', A, 'item.listed', 'x3', '2026-07-14T09:00:00Z', { zone_code: null }),
  event('edge-08', A, 'item.withdrawn', 'x3', '2026-07-15T09:00:00Z', { zone_code: null }),
  event('edge-08', A, 'item.withdrawn', 'x3', '2026-07-15T09:00:00Z', { zone_code: null }),

  // Council-b also has an item with the id x1. It is a different item.
  // Week of Monday 13 July. Outcome: C3. The x1 of council-a stays open.
  event('edge-09', B, 'item.listed', 'x1', '2026-07-14T10:00:00Z'),
  event('edge-10', B, 'handover.recorded', 'x1', '2026-07-15T10:00:00Z', { channel: 'p2p', partner_route: false }),

  // An event of council-b for x3. Council-b listed no x3: the event is
  // ignored. It must not make the x3 of council-a a C4.
  event('edge-11', B, 'item.check_failed', 'x3', '2026-07-15T11:00:00Z'),

  // Item x4 of council-a is listed after the cut-off: it is not counted.
  event('edge-12', A, 'item.listed', 'x4', '2026-07-20T08:00:00Z'),

  // Item x5 of council-a expires exactly at the cut-off: the event counts.
  // Week of Monday 13 July. Outcome: C5.
  event('edge-13', A, 'item.listed', 'x5', '2026-07-16T09:00:00Z'),
  event('edge-14', A, 'item.expired', 'x5', EDGE_CUTOFF_AT),
]

const none = { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 }

/** The totals of `edgeEvents` with `cutoffAt: EDGE_CUTOFF_AT`. Written by hand. */
export const edgeExpectedTotals: ExpectedTotals = {
  'council-a': {
    // x2: handed over to a neighbour.
    '2026-06-29': { ...none, C1: 1, C3: 1 },
    // x1: passed, matched, still open at the cut-off.
    '2026-07-06': { ...none, C1: 1, C2: 1, C6: 1, C7: 1 },
    // x3: withdrawn. x5: expired. x4 is after the cut-off.
    '2026-07-13': { ...none, C1: 2, C5: 2 },
  },
  'council-b': {
    // The x1 of council-b: handed over to a neighbour.
    '2026-07-13': { ...none, C1: 1, C3: 1 },
  },
}
