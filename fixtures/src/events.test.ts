import assert from 'node:assert/strict'
import { describe, expect, it } from 'vitest'
import { COUNT_IDS, EVENT_TYPES, sumRuleHolds, type ReportingEvent } from '@council/contracts'
import {
  CANARY,
  COUNCIL_IDS,
  COUNCILS,
  computeExpectedTotals,
  DEFAULT_SEED,
  DEFAULT_WEEKS,
  DEFAULT_CUTOFF_AT,
  EDGE_CUTOFF_AT,
  edgeEvents,
  edgeExpectedTotals,
  getDefaultEvents,
  getExpectedTotals,
  generateEvents,
  generateEventsWithLedger,
  LAST_WEEK_START,
  listingWeekStart,
  ukUtcOffsetMinutes,
  weekStarts,
} from './index'

const defaultEvents = getDefaultEvents()
const expectedTotals = getExpectedTotals()

describe('councils', () => {
  it('has three councils with 12 wards each', () => {
    expect(COUNCILS.map((c) => c.id)).toEqual(['council-a', 'council-b', 'council-c'])
    expect(COUNCILS[0]?.name).toBe('Sample Borough Council')
    for (const council of COUNCILS) {
      expect(council.zones).toHaveLength(12)
      const letter = council.id.slice(-1)
      expect(council.zones.map((z) => z.zone_code)).toEqual(
        Array.from({ length: 12 }, (_, i) => `${letter}-w${String(i + 1).padStart(2, '0')}`),
      )
      expect(new Set(council.zones.map((z) => z.name)).size).toBe(12)
    }
  })

  it('uses each ward name and each council name once', () => {
    const names = COUNCILS.flatMap((c) => c.zones.map((z) => z.name))
    expect(new Set(names).size).toBe(36)
    expect(new Set(COUNCILS.map((c) => c.name)).size).toBe(3)
  })

  it('ends the weeks in the listing week of Monday 2026-11-30', () => {
    expect(LAST_WEEK_START).toBe('2026-11-30')
    const weeks = weekStarts()
    expect(weeks).toHaveLength(DEFAULT_WEEKS)
    expect(weeks.at(-1)).toBe('2026-11-30')
    expect(weeks.slice(-4)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'])
    for (const week of weeks) expect(new Date(`${week}T00:00:00Z`).getUTCDay()).toBe(1)
    expect(() => weekStarts(0)).toThrow(RangeError)
    expect(() => weekStarts(7)).toThrow(RangeError)
  })
})

describe('generateEvents', () => {
  it('gives the same output for the same seed', () => {
    expect(generateEvents(42)).toEqual(generateEvents(42))
    expect(JSON.stringify(generateEvents(7, { weeks: 2 }))).toBe(
      JSON.stringify(generateEvents(7, { weeks: 2 })),
    )
  })

  it('gives a different output for a different seed', () => {
    expect(JSON.stringify(generateEvents(42))).not.toBe(JSON.stringify(generateEvents(43)))
  })

  it('makes valid events for the three councils and every week', () => {
    const events = defaultEvents
    expect(events).toEqual(generateEvents(DEFAULT_SEED))
    // Made once, on the first call. Nothing is generated at import.
    expect(getDefaultEvents()).toBe(events)
    expect(getExpectedTotals()).toBe(expectedTotals)
    expect(expectedTotals).toEqual(computeExpectedTotals(events, { cutoffAt: DEFAULT_CUTOFF_AT }))
    expect(DEFAULT_CUTOFF_AT).toBe('2026-12-07T00:00:00Z')
    expect(events.length).toBeGreaterThan(3000)
    const ids = new Set<string>()
    const zonesOf = new Map(COUNCILS.map((c) => [c.id as string, new Set(c.zones.map((z) => z.zone_code))]))
    const weeks = new Set(weekStarts())
    const eventTypes = new Set<string>(EVENT_TYPES)
    const utcTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
    const seenTypes = new Set<string>()
    const seenPairs = new Set<string>()
    // Every fixture event still gets every rule below. Node's strict assertions
    // avoid creating thousands of Vitest matcher wrappers in this hot loop;
    // each failure keeps the event id and the rule that failed.
    for (const event of events) {
      assert.equal(ids.has(event.event_id), false, `${event.event_id}: duplicate event id`)
      ids.add(event.event_id)
      assert.equal(eventTypes.has(event.type), true, `${event.event_id}: unknown event type`)
      seenTypes.add(event.type)
      assert.match(event.occurred_at, utcTime, `${event.event_id}: timestamp must be UTC ISO seconds`)
      const week = listingWeekStart(event.occurred_at)
      assert.equal(weeks.has(week), true, `${event.event_id}: event is outside the fixture weeks`)
      seenPairs.add(`${event.council_id}|${week}`)
      const zones = zonesOf.get(event.council_id)
      assert.notEqual(zones, undefined, `${event.event_id}: unknown council`)
      if (event.zone_code !== null) assert.equal(zones?.has(event.zone_code), true, `${event.event_id}: unknown council ward`)
      if (event.type === 'flytipping.reported') assert.equal(event.item_id, null, `${event.event_id}: fly-tipping must not identify an item`)
      if (event.type === 'handover.recorded' || event.type === 'recycling_point.used') {
        assert.notEqual(event.channel, undefined, `${event.event_id}: channel is missing`)
      }
      if (event.type.startsWith('item.') || event.type.startsWith('handover.')) {
        assert.notEqual(event.item_id, null, `${event.event_id}: item or handover must identify an item`)
      }
    }
    expect([...seenTypes].sort()).toEqual([...EVENT_TYPES].sort())
    expect(seenPairs.size).toBe(3 * DEFAULT_WEEKS)
    expect(events.some((e) => e.zone_code === null)).toBe(true)
  })

  it('lists each item once and keeps its events in its listing week', () => {
    const listedWeek = new Map<string, string>()
    for (const event of defaultEvents) {
      if (event.type !== 'item.listed') continue
      expect(listedWeek.has(event.item_id as string)).toBe(false)
      listedWeek.set(event.item_id as string, listingWeekStart(event.occurred_at))
    }
    const listedAt = new Map(
      defaultEvents.filter((e) => e.type === 'item.listed').map((e) => [e.item_id, e.occurred_at]),
    )
    for (const event of defaultEvents) {
      if (event.item_id === null || event.type === 'item.listed') continue
      if (!listedWeek.has(event.item_id)) {
        expect(event.type).toBe('recycling_point.used')
        continue
      }
      expect(listingWeekStart(event.occurred_at)).toBe(listedWeek.get(event.item_id))
      expect(event.occurred_at > (listedAt.get(event.item_id) as string)).toBe(true)
    }
  })

  it('is sorted by time', () => {
    const times = defaultEvents.map((e) => e.occurred_at)
    expect(times).toEqual([...times].sort())
  })

  it('honours the options', () => {
    const one = generateEvents(5, { weeks: 1, councils: ['council-c'] })
    expect(new Set(one.map((e) => e.council_id))).toEqual(new Set(['council-c']))
    expect(new Set(one.map((e) => listingWeekStart(e.occurred_at)))).toEqual(new Set(['2026-11-30']))
    expect(() => generateEvents(1.5)).toThrow(RangeError)
    expect(() => generateEvents(1, { weeks: 9 })).toThrow(RangeError)
  })

  it('uses no clock and no Math.random', () => {
    const random = Math.random
    const now = Date.now
    Math.random = () => {
      throw new Error('Math.random was called')
    }
    Date.now = () => {
      throw new Error('Date.now was called')
    }
    try {
      expect(generateEvents(3, { weeks: 1 }).length).toBeGreaterThan(0)
    } finally {
      Math.random = random
      Date.now = now
    }
  })
})

describe('expectedTotals', () => {
  it('has raw counts C1 to C8 for every council and week', () => {
    expect(Object.keys(expectedTotals).sort()).toEqual([...COUNCIL_IDS])
    for (const council of COUNCIL_IDS) {
      expect(Object.keys(expectedTotals[council] ?? {}).sort()).toEqual(weekStarts())
      for (const week of weekStarts()) {
        const counts = expectedTotals[council]?.[week]
        expect(Object.keys(counts ?? {}).sort()).toEqual([...COUNT_IDS])
      }
    }
  })

  it('satisfies the sum rule for every council and week', () => {
    let checked = 0
    for (const council of COUNCIL_IDS) {
      for (const week of weekStarts()) {
        const counts = expectedTotals[council]?.[week]
        if (!counts) throw new Error(`No totals: ${council} ${week}`)
        expect(sumRuleHolds(counts)).toBe(true)
        expect(counts.C1).toBeGreaterThan(0)
        expect(counts.C2).toBeLessThanOrEqual(counts.C1)
        expect(counts.C7).toBeLessThanOrEqual(counts.C1)
        for (const id of COUNT_IDS) expect(counts[id]).toBeGreaterThan(0)
        checked += 1
      }
    }
    expect(checked).toBe(18)
  })

  it('holds for other seeds too', () => {
    for (const seed of [1, 2, 99]) {
      const totals = computeExpectedTotals(generateEvents(seed))
      for (const byWeek of Object.values(totals)) {
        for (const counts of Object.values(byWeek)) expect(sumRuleHolds(counts)).toBe(true)
      }
    }
  })

  it('equals the outcome that the generator intended for each item', () => {
    for (const seed of [DEFAULT_SEED, 11]) {
      const { events, ledger } = generateEventsWithLedger(seed)
      expect(computeExpectedTotals(events)).toEqual(ledger)
    }
  })

  it('applies the outcome order: check failed, partner handover, handover, stayed, open', () => {
    const base = { council_id: 'council-a', zone_code: 'a-w01', actor_class: 'resident' as const }
    const at = (day: number) => `2026-12-0${day}T10:00:00Z`
    const listed = (id: string) => ({ ...base, event_id: `l-${id}`, type: 'item.listed' as const, occurred_at: at(1), item_id: id })
    const totals = computeExpectedTotals([
      listed('i1'),
      { ...base, event_id: 'e1', type: 'item.check_failed', occurred_at: at(2), item_id: 'i1' },
      { ...base, event_id: 'e2', type: 'handover.recorded', occurred_at: at(3), item_id: 'i1', channel: 'p2p' },
      listed('i2'),
      { ...base, event_id: 'e3', type: 'handover.refused', occurred_at: at(2), item_id: 'i2' },
      { ...base, event_id: 'e4', type: 'handover.recorded', occurred_at: at(3), item_id: 'i2', channel: 'p2p' },
      { ...base, event_id: 'e5', type: 'handover.recorded', occurred_at: at(4), item_id: 'i2', channel: 'b2c', partner_route: true },
      listed('i3'),
      { ...base, event_id: 'e6', type: 'item.expired', occurred_at: at(2), item_id: 'i3' },
      { ...base, event_id: 'e7', type: 'handover.recorded', occurred_at: at(3), item_id: 'i3', channel: 'p2p' },
      listed('i4'),
      { ...base, event_id: 'e8', type: 'item.withdrawn', occurred_at: at(2), item_id: 'i4' },
      { ...base, event_id: 'e9', type: 'item.check_passed', occurred_at: at(2), item_id: 'i4' },
      listed('i5'),
      { ...base, event_id: 'e10', type: 'item.matched', occurred_at: at(2), item_id: 'i5' },
      { ...base, event_id: 'e11', type: 'recycling_point.used', occurred_at: at(2), item_id: 'not-listed', channel: 'recycling_point' },
      { ...base, event_id: 'e12', type: 'flytipping.reported', occurred_at: at(2), item_id: null },
    ])
    expect(totals).toEqual({
      'council-a': { '2026-11-30': { C1: 5, C2: 1, C3: 1, C4: 1, C5: 1, C6: 1, C7: 1, C8: 1 } },
    })
  })
})

describe('listingWeekStart', () => {
  it('uses Monday 00:00 Europe/London in winter time', () => {
    expect(listingWeekStart('2026-11-30T00:00:00Z')).toBe('2026-11-30')
    expect(listingWeekStart('2026-11-29T23:59:59Z')).toBe('2026-11-23')
    expect(listingWeekStart('2026-12-06T23:59:59Z')).toBe('2026-11-30')
  })

  it('uses Monday 00:00 Europe/London in summer time', () => {
    // Sunday 23:30 UTC in July is Monday 00:30 in London.
    expect(listingWeekStart('2026-07-05T23:30:00Z')).toBe('2026-07-06')
    expect(listingWeekStart('2026-07-05T23:00:00Z')).toBe('2026-07-06')
    expect(listingWeekStart('2026-07-05T22:59:59Z')).toBe('2026-06-29')
    expect(listingWeekStart('2026-07-12T22:59:59Z')).toBe('2026-07-06')
  })

  it('is correct on the weekend when the clocks go forward (29 March 2026)', () => {
    expect(ukUtcOffsetMinutes('2026-03-29T00:59:59Z')).toBe(0)
    expect(ukUtcOffsetMinutes('2026-03-29T01:00:00Z')).toBe(60)
    // The week of 23 March starts in winter time and ends in summer time.
    expect(listingWeekStart('2026-03-22T23:30:00Z')).toBe('2026-03-16')
    expect(listingWeekStart('2026-03-23T00:00:00Z')).toBe('2026-03-23')
    expect(listingWeekStart('2026-03-29T00:59:59Z')).toBe('2026-03-23')
    expect(listingWeekStart('2026-03-29T01:00:00Z')).toBe('2026-03-23')
    expect(listingWeekStart('2026-03-29T22:59:59Z')).toBe('2026-03-23')
    expect(listingWeekStart('2026-03-29T23:00:00Z')).toBe('2026-03-30')
  })

  it('is correct on the weekend when the clocks go back (25 October 2026)', () => {
    expect(ukUtcOffsetMinutes('2026-10-25T00:59:59Z')).toBe(60)
    expect(ukUtcOffsetMinutes('2026-10-25T01:00:00Z')).toBe(0)
    // The week of 19 October starts in summer time and ends in winter time.
    expect(listingWeekStart('2026-10-18T22:59:59Z')).toBe('2026-10-12')
    expect(listingWeekStart('2026-10-18T23:00:00Z')).toBe('2026-10-19')
    expect(listingWeekStart('2026-10-25T00:30:00Z')).toBe('2026-10-19')
    expect(listingWeekStart('2026-10-25T01:30:00Z')).toBe('2026-10-19')
    expect(listingWeekStart('2026-10-25T23:30:00Z')).toBe('2026-10-19')
    expect(listingWeekStart('2026-10-26T00:00:00Z')).toBe('2026-10-26')
  })

  it('uses the last Sunday of March and October in other years', () => {
    expect(ukUtcOffsetMinutes('2027-03-28T00:59:59Z')).toBe(0)
    expect(ukUtcOffsetMinutes('2027-03-28T01:00:00Z')).toBe(60)
    expect(ukUtcOffsetMinutes('2027-10-31T00:59:59Z')).toBe(60)
    expect(ukUtcOffsetMinutes('2027-10-31T01:00:00Z')).toBe(0)
    expect(ukUtcOffsetMinutes('2026-01-15T12:00:00Z')).toBe(0)
    expect(ukUtcOffsetMinutes('2026-07-15T12:00:00Z')).toBe(60)
    expect(() => listingWeekStart('not a time')).toThrow(RangeError)
  })
})

describe('computeExpectedTotals, hard cases', () => {
  const base = { zone_code: 'a-w01', actor_class: 'resident' as const }
  const event = (
    event_id: string,
    council_id: string,
    type: ReportingEvent['type'],
    item_id: string | null,
    occurred_at: string,
    extra: Partial<ReportingEvent> = {},
  ): ReportingEvent => ({ ...base, event_id, council_id, type, item_id, occurred_at, ...extra })

  it('keeps apart two councils that use the same item id', () => {
    const totals = computeExpectedTotals([
      event('1', 'council-a', 'item.listed', 'same', '2026-12-01T10:00:00Z'),
      event('2', 'council-b', 'item.listed', 'same', '2026-12-02T10:00:00Z'),
      event('3', 'council-b', 'item.check_failed', 'same', '2026-12-02T11:00:00Z'),
      event('4', 'council-a', 'handover.recorded', 'same', '2026-12-03T10:00:00Z', { channel: 'p2p' }),
    ])
    expect(totals).toEqual({
      'council-a': { '2026-11-30': { C1: 1, C2: 0, C3: 1, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 } },
      'council-b': { '2026-11-30': { C1: 1, C2: 0, C3: 0, C4: 1, C5: 0, C6: 0, C7: 0, C8: 0 } },
    })
  })

  it('ignores an event for an item that the council did not list', () => {
    const totals = computeExpectedTotals([
      event('1', 'council-a', 'item.listed', 'mine', '2026-12-01T10:00:00Z'),
      event('2', 'council-b', 'item.check_failed', 'mine', '2026-12-01T11:00:00Z'),
    ])
    expect(totals).toEqual({
      'council-a': { '2026-11-30': { C1: 1, C2: 0, C3: 0, C4: 0, C5: 0, C6: 1, C7: 0, C8: 0 } },
    })
  })

  it('counts an event id once', () => {
    const listed = event('1', 'council-a', 'item.listed', 'i', '2026-12-01T10:00:00Z')
    const totals = computeExpectedTotals([listed, { ...listed }, listed])
    expect(totals['council-a']?.['2026-11-30']?.C1).toBe(1)
  })

  it('keeps apart two councils that use the same event id', () => {
    const totals = computeExpectedTotals([
      event('same', 'council-a', 'item.listed', 'i', '2026-12-01T10:00:00Z'),
      event('same', 'council-b', 'item.listed', 'i', '2026-12-01T10:00:00Z'),
    ])
    expect(totals['council-a']?.['2026-11-30']?.C1).toBe(1)
    expect(totals['council-b']?.['2026-11-30']?.C1).toBe(1)
  })

  it('counts an event at the cut-off, and not after it', () => {
    const events = [
      event('1', 'council-a', 'item.listed', 'i', '2026-12-01T10:00:00Z'),
      event('2', 'council-a', 'item.withdrawn', 'i', '2026-12-07T00:00:00Z'),
    ]
    const at = (cutoffAt: string) => computeExpectedTotals(events, { cutoffAt })['council-a']?.['2026-11-30']
    expect(at('2026-12-07T00:00:00Z')).toMatchObject({ C1: 1, C5: 1, C6: 0 })
    expect(at('2026-12-06T23:59:59Z')).toMatchObject({ C1: 1, C5: 0, C6: 1 })
    expect(computeExpectedTotals(events, { cutoffAt: '2026-12-01T09:59:59Z' })).toEqual({})
    expect(() => computeExpectedTotals(events, { cutoffAt: 'soon' })).toThrow(RangeError)
  })
})

describe('edgeEvents', () => {
  it('has the hard cases that it names', () => {
    const ids = edgeEvents.map((e) => e.event_id)
    expect(new Set(ids).size).toBeLessThan(ids.length)
    expect(edgeEvents.some((e) => e.zone_code === null)).toBe(true)
    expect(edgeEvents.some((e) => e.occurred_at > new Date(Date.parse(EDGE_CUTOFF_AT)).toISOString())).toBe(true)
    expect(edgeEvents.some((e) => e.occurred_at === '2026-07-05T23:30:00Z')).toBe(true)
    // Monday 20 July 2026, 00:00 in London.
    expect(EDGE_CUTOFF_AT).toBe('2026-07-19T23:00:00Z')
    const byItem = new Map<string, Set<string>>()
    for (const e of edgeEvents) {
      if (e.item_id !== null) byItem.set(e.item_id, (byItem.get(e.item_id) ?? new Set()).add(e.council_id))
    }
    expect([...byItem.values()].some((councils) => councils.size === 2)).toBe(true)
  })

  it('gives the totals that were reasoned by hand', () => {
    const zero = { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 }
    expect(edgeExpectedTotals).toEqual({
      'council-a': {
        '2026-06-29': { ...zero, C1: 1, C3: 1 },
        '2026-07-06': { ...zero, C1: 1, C2: 1, C6: 1, C7: 1 },
        '2026-07-13': { ...zero, C1: 2, C5: 2 },
      },
      'council-b': { '2026-07-13': { ...zero, C1: 1, C3: 1 } },
    })
    expect(computeExpectedTotals(edgeEvents, { cutoffAt: EDGE_CUTOFF_AT })).toEqual(edgeExpectedTotals)
    for (const byWeek of Object.values(edgeExpectedTotals)) {
      for (const counts of Object.values(byWeek)) expect(sumRuleHolds(counts)).toBe(true)
    }
  })

  it('gives other totals when the order of the events changes nothing but the cut-off does', () => {
    const reversed = [...edgeEvents].reverse()
    expect(computeExpectedTotals(reversed, { cutoffAt: EDGE_CUTOFF_AT })).toEqual(edgeExpectedTotals)
    const late = computeExpectedTotals(edgeEvents)
    // With no cut-off, the late partner handover and the late listing count.
    expect(late['council-a']?.['2026-07-06']).toMatchObject({ C1: 1, C6: 0, C8: 1 })
    expect(late['council-a']?.['2026-07-20']).toMatchObject({ C1: 1, C6: 1 })
  })
})

describe('canary', () => {
  it('is the agreed string', () => {
    expect(CANARY).toBe('CANARY-COUNCIL-B-7f3a')
  })

  it('appears in council-b data', () => {
    const b = COUNCILS.find((c) => c.id === 'council-b')
    expect(JSON.stringify(b)).toContain(CANARY)
    expect(b?.zones.some((z) => z.name.includes(CANARY))).toBe(true)
    expect(JSON.stringify(defaultEvents.filter((e) => e.council_id === 'council-b'))).toContain(CANARY)
  })

  it('appears nowhere in council-a or council-c data', () => {
    for (const id of ['council-a', 'council-c']) {
      expect(JSON.stringify(COUNCILS.find((c) => c.id === id))).not.toContain(CANARY)
      expect(JSON.stringify(defaultEvents.filter((e) => e.council_id === id))).not.toContain(CANARY)
      expect(JSON.stringify(expectedTotals[id])).not.toContain(CANARY)
    }
  })
})
