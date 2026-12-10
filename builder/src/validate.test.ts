import { describe, expect, it } from 'vitest'
import type { ReportingEvent } from '@council/contracts'
import { getDefaultEvents } from '@council/fixtures'
import { validateEvents } from './validate'

const COUNCILS = ['council-a', 'council-b']

const good: ReportingEvent = {
  event_id: 'e-1',
  type: 'item.listed',
  occurred_at: '2026-11-30T10:00:00Z',
  council_id: 'council-a',
  zone_code: 'a-w01',
  item_id: 'x1',
  actor_class: 'resident',
  material: 'wood',
  category: 'Furniture',
}

const reasonOf = (event: unknown): string | undefined =>
  validateEvents([event], { councilIds: COUNCILS }).rejected[0]?.reason

describe('validateEvents', () => {
  it('accepts every default fixture event', () => {
    const events = getDefaultEvents()
    const { valid, rejected } = validateEvents(events, { councilIds: ['council-a', 'council-b', 'council-c'] })
    expect(rejected).toEqual([])
    expect(valid).toHaveLength(events.length)
  })

  it('accepts a good event', () => {
    expect(validateEvents([good], { councilIds: COUNCILS })).toEqual({ valid: [good], rejected: [] })
  })

  it('rejects each kind of bad event with a reason and never throws', () => {
    expect(reasonOf({ ...good, type: 'item.sold' })).toBe('bad type')
    expect(reasonOf({ ...good, occurred_at: '2026-11-30T10:00:00+01:00' })).toBe('bad time')
    expect(reasonOf({ ...good, council_id: 'council-z' })).toBe('council not configured')
    expect(reasonOf({ ...good, zone_code: '../a' })).toBe('bad zone code')
    expect(reasonOf({ ...good, item_id: null })).toBe('item id missing')
    expect(reasonOf({ ...good, type: 'flytipping.reported', item_id: 'x1' })).toBe('item id on a fly-tipping report')
    expect(reasonOf({ ...good, actor_class: 'robot' })).toBe('bad actor class')
    expect(reasonOf({ ...good, material: 'gold' })).toBe('bad material')
    expect(reasonOf({ ...good, channel: 'drone' })).toBe('bad channel')
    expect(reasonOf({ ...good, type: 'handover.recorded' })).toBe('channel missing')
    expect(reasonOf({ ...good, type: 'recycling_point.used', item_id: null })).toBe('channel missing')
    expect(reasonOf({ ...good, partner_route: 'yes' })).toBe('bad partner route')
    expect(reasonOf({ ...good, event_id: '' })).toBe('event id missing')
    expect(reasonOf(null)).toBe('not an object')
    expect(reasonOf('text')).toBe('not an object')
  })

  it('accepts a recycling point use with or without an item', () => {
    const drop = { ...good, type: 'recycling_point.used', channel: 'recycling_point' }
    expect(validateEvents([drop, { ...drop, event_id: 'e-2', item_id: null }], { councilIds: COUNCILS }).valid).toHaveLength(2)
  })

  it('drops a duplicate event id of the same council once, and counts it', () => {
    const { valid, rejected } = validateEvents([good, good, { ...good }], { councilIds: COUNCILS })
    expect(valid).toEqual([good])
    expect(rejected).toEqual([
      { event_id: 'e-1', reason: 'duplicate event id' },
      { event_id: 'e-1', reason: 'duplicate event id' },
    ])
  })

  it('keeps the same event id of two councils: ids are per council', () => {
    const other = { ...good, council_id: 'council-b', zone_code: 'b-w01' }
    expect(validateEvents([good, other], { councilIds: COUNCILS }).valid).toEqual([good, other])
  })
})
