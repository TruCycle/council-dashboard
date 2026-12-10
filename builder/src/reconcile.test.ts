import { describe, expect, it } from 'vitest'
import { COUNT_IDS, sumRuleHolds, type CountId, type ReportingEvent } from '@council/contracts'
import {
  DEFAULT_CUTOFF_AT,
  EDGE_CUTOFF_AT,
  edgeEvents,
  edgeExpectedTotals,
  getDefaultEvents,
  getExpectedTotals,
} from '@council/fixtures'
import { METHOD_V1_CAPTURED, reconcile } from './reconcile'

const ALL: CountId[] = [...COUNT_IDS]

describe('reconcile: equality with the independent pass', () => {
  it('equals getExpectedTotals() for every council and week of the default events', () => {
    const events = getDefaultEvents()
    const expected = getExpectedTotals()
    let checked = 0
    for (const [councilId, weeks] of Object.entries(expected)) {
      for (const [weekStart, totals] of Object.entries(weeks)) {
        expect(reconcile(events, { councilId, weekStart, cutoffAt: DEFAULT_CUTOFF_AT, captured: ALL })).toEqual(totals)
        checked += 1
      }
    }
    expect(checked).toBe(18)
  })

  it('equals edgeExpectedTotals for the edge events', () => {
    for (const [councilId, weeks] of Object.entries(edgeExpectedTotals)) {
      for (const [weekStart, totals] of Object.entries(weeks)) {
        expect(reconcile(edgeEvents, { councilId, weekStart, cutoffAt: EDGE_CUTOFF_AT, captured: ALL })).toEqual(totals)
      }
    }
    // The week after the cut-off has nothing: x4 was listed after it.
    const empty = reconcile(edgeEvents, { councilId: 'council-a', weekStart: '2026-07-20', cutoffAt: EDGE_CUTOFF_AT, captured: ALL })
    expect(empty.C1).toBe(0)
  })
})

const at = (day: string, time = '10:00:00') => `${day}T${time}Z`
function ev(id: string, type: ReportingEvent['type'], item: string, occurred_at: string, extra: Partial<ReportingEvent> = {}): ReportingEvent {
  return { event_id: id, type, occurred_at, council_id: 'council-a', zone_code: 'a-w01', item_id: item, actor_class: 'resident', ...extra }
}

describe('reconcile: rules', () => {
  const week = '2026-11-30'
  const cutoffAt = '2026-12-07T00:00:00Z'
  const events: ReportingEvent[] = [
    ev('1', 'item.listed', 'i1', at('2026-11-30')),
    ev('2', 'item.check_failed', 'i1', at('2026-11-30', '11:00:00')),
    ev('3', 'handover.recorded', 'i1', at('2026-12-01'), { channel: 'p2p' }),
    ev('4', 'item.listed', 'i2', at('2026-11-30')),
    ev('5', 'item.withdrawn', 'i2', at('2026-12-01')),
    ev('6', 'item.listed', 'i3', at('2026-11-30')),
    ev('7', 'item.check_passed', 'i3', at('2026-11-30', '11:00:00')),
    ev('8', 'item.matched', 'i3', at('2026-12-01')),
    ev('9', 'handover.recorded', 'i3', at('2026-12-02'), { channel: 'b2c', partner_route: true, partner_org_id: 'org-a-01' }),
    ev('10', 'item.listed', 'i4', at('2026-12-01')),
    ev('11', 'handover.refused', 'i4', at('2026-12-02')),
    ev('12', 'item.listed', 'i5', at('2026-12-01')),
    ev('13', 'handover.recorded', 'i5', at('2026-12-02'), { channel: 'p2p', partner_route: false }),
  ]

  it('uses the outcome order with every count captured', () => {
    expect(reconcile(events, { councilId: 'council-a', weekStart: week, cutoffAt, captured: ALL })).toEqual({
      C1: 5, C2: 1, C3: 1, C4: 1, C5: 2, C6: 0, C7: 1, C8: 1,
    })
  })

  it('ignores events that only feed a count that is not captured (method v1)', () => {
    // C4 and C5 not captured: the failed check of i1 is ignored, so its
    // handover is its outcome (C3). The withdrawn and refused items stay open.
    expect(reconcile(events, { councilId: 'council-a', weekStart: week, cutoffAt, captured: METHOD_V1_CAPTURED })).toEqual({
      C1: 5, C2: 0, C3: 2, C4: 0, C5: 0, C6: 2, C7: 1, C8: 1,
    })
    expect(METHOD_V1_CAPTURED).toEqual(['C1', 'C3', 'C6', 'C7', 'C8'])
  })

  it('keeps the sum rule on raw counts for every set of captured counts', () => {
    const withDefaults = [...events, ...getDefaultEvents().filter((e) => e.council_id === 'council-a' && e.occurred_at >= '2026-11-30')]
    for (let mask = 0; mask < 256; mask++) {
      const captured = ALL.filter((_, i) => mask & (1 << i))
      const raw = reconcile(withDefaults, { councilId: 'council-a', weekStart: week, cutoffAt, captured })
      expect(sumRuleHolds(raw)).toBe(true)
    }
  })

  it('ignores events after the cut-off, duplicates, and events of another council', () => {
    const extra: ReportingEvent[] = [
      ev('1', 'item.listed', 'i1', at('2026-11-30')),
      ev('20', 'item.expired', 'i5', at('2026-12-07', '00:00:01')),
      { ...ev('21', 'item.check_failed', 'i3', at('2026-12-01')), council_id: 'council-b' },
      { ...ev('22', 'item.listed', 'i9', at('2026-12-01')), council_id: 'council-b' },
    ]
    const raw = reconcile([...events, ...extra], { councilId: 'council-a', weekStart: week, cutoffAt, captured: ALL })
    expect(raw).toEqual({ C1: 5, C2: 1, C3: 1, C4: 1, C5: 2, C6: 0, C7: 1, C8: 1 })
  })

  it('counts an event at exactly the cut-off', () => {
    const late = [...events, ev('30', 'item.listed', 'i6', '2026-12-06T23:59:59Z'), ev('31', 'item.expired', 'i6', cutoffAt)]
    const raw = reconcile(late, { councilId: 'council-a', weekStart: week, cutoffAt, captured: ALL })
    expect(raw.C1).toBe(6)
    expect(raw.C5).toBe(3)
  })

  it('refuses a week start that is not a Monday', () => {
    expect(() => reconcile(events, { councilId: 'council-a', weekStart: '2026-12-01', cutoffAt, captured: ALL })).toThrow(RangeError)
  })
})
