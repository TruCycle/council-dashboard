/**
 * The expected raw counts C1 to C8, from a simple pass over the events.
 * This file does not share code with the generator. The builder is tested
 * against it.
 *
 * Cohort rule: C1 is the items listed in the week. Each C1 item has exactly
 * one outcome, in this order:
 *   1. check failed                      -> C4
 *   2. handover with partner_route       -> C8
 *   3. other handover                    -> C3
 *   4. withdrawn, expired or refused     -> C5
 *   5. otherwise                         -> C6
 * C2 (passed check) and C7 (matched) are stages of the same C1 items.
 * An event counts for the listing week of its item, whenever it occurred.
 */
import type { CountId, EventType, ReportingEvent } from '@council/contracts'

export type RawCounts = Record<CountId, number>
/** `totals[council_id][week_start]`. */
export type ExpectedTotals = Record<string, Record<string, RawCounts>>

const DAY_MS = 86_400_000

/**
 * The Monday of the week of a time, as a date.
 * Fixture weeks are all in winter time, so the UTC Monday is the UK Monday.
 */
export function listingWeekStart(occurredAt: string): string {
  const ms = Date.parse(occurredAt)
  if (Number.isNaN(ms)) throw new RangeError(`Bad time: ${occurredAt}`)
  const daysSinceMonday = (new Date(ms).getUTCDay() + 6) % 7
  const dayStart = Math.floor(ms / DAY_MS) * DAY_MS
  return new Date(dayStart - daysSinceMonday * DAY_MS).toISOString().slice(0, 10)
}

export function emptyCounts(): RawCounts {
  return { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 }
}

interface ItemFacts {
  council_id: string
  week: string
  types: Set<EventType>
  partnerHandover: boolean
}

export function computeExpectedTotals(events: readonly ReportingEvent[]): ExpectedTotals {
  const items = new Map<string, ItemFacts>()
  for (const event of events) {
    if (event.type === 'item.listed' && event.item_id !== null) {
      items.set(event.item_id, {
        council_id: event.council_id,
        week: listingWeekStart(event.occurred_at),
        types: new Set(),
        partnerHandover: false,
      })
    }
  }
  for (const event of events) {
    if (event.item_id === null) continue
    const item = items.get(event.item_id)
    if (!item || item.council_id !== event.council_id) continue
    item.types.add(event.type)
    if (event.type === 'handover.recorded' && event.partner_route === true) item.partnerHandover = true
  }

  const totals: ExpectedTotals = {}
  for (const item of items.values()) {
    const byWeek = (totals[item.council_id] ??= {})
    const counts = (byWeek[item.week] ??= emptyCounts())
    const has = (type: EventType) => item.types.has(type)
    counts.C1 += 1
    if (has('item.check_passed')) counts.C2 += 1
    if (has('item.matched')) counts.C7 += 1
    if (has('item.check_failed')) counts.C4 += 1
    else if (item.partnerHandover) counts.C8 += 1
    else if (has('handover.recorded')) counts.C3 += 1
    else if (has('item.withdrawn') || has('item.expired') || has('handover.refused')) counts.C5 += 1
    else counts.C6 += 1
  }
  return totals
}
