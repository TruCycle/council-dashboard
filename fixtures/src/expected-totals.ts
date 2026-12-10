/**
 * The expected raw counts C1 to C8, from a simple pass over the events.
 * This file does not share code with the generator. The builder is tested
 * against it.
 *
 * Rules:
 * - Cut-off. An event counts when it occurred at or before `cutoffAt`. A later
 *   event is ignored, also a later `item.listed`. With no `cutoffAt`, every
 *   event counts.
 * - Duplicates. An event is the pair of `council_id` and `event_id`. It counts
 *   once. Later events with the same pair are ignored. Two councils can use the
 *   same event id.
 * - Items. An item is the pair of `council_id` and `item_id`. Two councils can
 *   use the same item id. An event for an item that its council did not list
 *   is ignored.
 * - Week. The listing week is the week (Monday 00:00 Europe/London) of the
 *   `item.listed` event. Every count of an item is in its listing week,
 *   whenever the other events occurred.
 * - Cohort. C1 is the items listed in the week. Each C1 item has exactly one
 *   outcome, in this order:
 *     1. check failed                      -> C4
 *     2. handover with partner_route       -> C8
 *     3. other handover                    -> C3
 *     4. withdrawn, expired or refused     -> C5
 *     5. otherwise                         -> C6
 *   C2 (passed check) and C7 (matched) are stages of the same C1 items.
 */
import type { CountId, EventType, ReportingEvent } from '@council/contracts'

export type RawCounts = Record<CountId, number>
/** `totals[council_id][week_start]`. */
export type ExpectedTotals = Record<string, Record<string, RawCounts>>

export interface ExpectedTotalsOptions {
  /** UTC, ISO 8601. Events after this time are ignored. */
  cutoffAt?: string
}

const DAY_MS = 86_400_000

/** 01:00 UTC on the last Sunday of a month (month 0 is January). */
function lastSundayAt1am(year: number, month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0))
  return Date.UTC(year, month, lastDay.getUTCDate() - lastDay.getUTCDay(), 1)
}

function parseTime(time: string): number {
  const ms = Date.parse(time)
  if (Number.isNaN(ms)) throw new RangeError(`Bad time: ${time}`)
  return ms
}

/**
 * The UK offset from UTC at a time, in minutes: 60 in summer time, else 0.
 * UK summer time runs from 01:00 UTC on the last Sunday of March to 01:00 UTC
 * on the last Sunday of October. No locale data is used.
 */
export function ukUtcOffsetMinutes(time: string): number {
  const ms = parseTime(time)
  const year = new Date(ms).getUTCFullYear()
  return ms >= lastSundayAt1am(year, 2) && ms < lastSundayAt1am(year, 9) ? 60 : 0
}

/** The Monday of the Europe/London week of a time, as a date. */
export function listingWeekStart(occurredAt: string): string {
  // The UK wall clock, read with the UTC getters.
  const local = parseTime(occurredAt) + ukUtcOffsetMinutes(occurredAt) * 60_000
  const daysSinceMonday = (new Date(local).getUTCDay() + 6) % 7
  const dayStart = Math.floor(local / DAY_MS) * DAY_MS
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

/** A council id never holds a line break, so this key cannot collide. */
const itemKey = (councilId: string, itemId: string): string => `${councilId}\n${itemId}`

export function computeExpectedTotals(
  events: readonly ReportingEvent[],
  options: ExpectedTotalsOptions = {},
): ExpectedTotals {
  const cutoff = options.cutoffAt === undefined ? Number.POSITIVE_INFINITY : parseTime(options.cutoffAt)

  // The events that count: at or before the cut-off, each council and event id once.
  const seen = new Set<string>()
  const counted: ReportingEvent[] = []
  for (const event of events) {
    const id = `${event.council_id}\u0000${event.event_id}`
    if (seen.has(id)) continue
    seen.add(id)
    if (parseTime(event.occurred_at) <= cutoff) counted.push(event)
  }

  const items = new Map<string, ItemFacts>()
  for (const event of counted) {
    if (event.type !== 'item.listed' || event.item_id === null) continue
    const key = itemKey(event.council_id, event.item_id)
    if (items.has(key)) continue
    items.set(key, {
      council_id: event.council_id,
      week: listingWeekStart(event.occurred_at),
      types: new Set(),
      partnerHandover: false,
    })
  }
  for (const event of counted) {
    if (event.item_id === null) continue
    const item = items.get(itemKey(event.council_id, event.item_id))
    if (!item) continue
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

