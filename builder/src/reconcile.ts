/**
 * Raw counts C1 to C8 of one council and one listing week.
 *
 * Rules (the same as the independent pass `fixtures/src/expected-totals.ts`):
 * - Cut-off. An event counts when it occurred at or before `cutoffAt`.
 * - Duplicates. A council and event id count once: the first event counts.
 * - Items. An item is the pair of council and item id. An event for an item
 *   that its council did not list (by the cut-off) is ignored.
 * - Week. The listing week is the Europe/London week (Monday 00:00) of the
 *   first `item.listed` event of the item. Every count of an item is in its
 *   listing week, whenever its other events occurred.
 * - Cohort. C1 is the items listed in the week. Each has exactly one outcome,
 *   in this order: check failed -> C4; handover with partner_route -> C8;
 *   other handover -> C3; withdrawn, expired or refused -> C5; else C6.
 *   C2 (passed check) and C7 (matched) are stages of the same items.
 *
 * Captured counts. `captured` lists the counts that the resident app records.
 * An event that only feeds a count that is not captured is ignored for the
 * cohort: the step of that count in the outcome order is skipped. So with C4
 * and C5 not captured (method v1), a failed check is ignored and a withdrawn,
 * expired or refused item stays C6. With C8 not captured, a partner-route
 * handover is ignored (it is not an "other handover"). C6 is the rest, so it
 * is never skipped. Each item still has exactly one outcome, so the sum rule
 * C3 + C4 + C5 + C6 + C8 = C1 holds on raw counts for any `captured`. A count
 * that is not captured is 0, except C1 and C6, which are always counted.
 */
import {
  COUNT_IDS,
  isMonday,
  type CountId,
  type EventType,
  type ExchangeChannel,
  type MaterialType,
  type OutcomeCountId,
  type ReportingEvent,
} from '@council/contracts'
import { parseTime, ukWeekStart } from './time'

export type RawCounts = Record<CountId, number>

/** Method v1 of the PRD: the counts that the resident app records. */
export const METHOD_V1_CAPTURED: CountId[] = ['C1', 'C3', 'C6', 'C7', 'C8']

export function emptyCounts(): RawCounts {
  return { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 }
}

/** The facts of one listed item that the snapshot files need. */
export interface ItemFacts {
  item_id: string
  week: string
  zone_code: string | null
  category: string | undefined
  material: MaterialType | undefined
  outcome: OutcomeCountId
  passed: boolean
  matched: boolean
  /** The handover that gave the outcome C3 or C8. */
  handover: { channel: ExchangeChannel; partner_org_id: string | undefined } | null
}

export interface CohortOptions {
  councilId: string
  cutoffAt: string
  captured: readonly CountId[]
}

/** Events of one council, at or before the cut-off, each council and id once, in time order. */
export function eventsOfCouncil(events: readonly ReportingEvent[], councilId: string, cutoffAt: string): ReportingEvent[] {
  const cutoff = parseTime(cutoffAt)
  const seen = new Set<string>()
  const out: { ms: number; event: ReportingEvent }[] = []
  for (const event of events) {
    if (event.council_id !== councilId) continue
    if (seen.has(event.event_id)) continue
    seen.add(event.event_id)
    const ms = parseTime(event.occurred_at)
    if (ms <= cutoff) out.push({ ms, event })
  }
  // Time order, then event id: the first handover of an item is well defined.
  out.sort((a, b) => a.ms - b.ms || (a.event.event_id < b.event.event_id ? -1 : a.event.event_id > b.event.event_id ? 1 : 0))
  return out.map((e) => e.event)
}

/** Every item of one council that was listed by the cut-off, with its outcome. */
export function cohortItems(events: readonly ReportingEvent[], options: CohortOptions): ItemFacts[] {
  for (const id of options.captured) if (!(COUNT_IDS as readonly string[]).includes(id)) throw new RangeError(`Bad count id: ${id}`)
  const captured = new Set<CountId>(options.captured)
  const own = eventsOfCouncil(events, options.councilId, options.cutoffAt)

  const listings = new Map<string, ReportingEvent>()
  for (const e of own) if (e.type === 'item.listed' && e.item_id !== null && !listings.has(e.item_id)) listings.set(e.item_id, e)

  const byItem = new Map<string, ReportingEvent[]>()
  for (const e of own) {
    if (e.item_id === null || !listings.has(e.item_id)) continue
    const list = byItem.get(e.item_id) ?? []
    list.push(e)
    byItem.set(e.item_id, list)
  }

  const items: ItemFacts[] = []
  for (const [itemId, listing] of listings) {
    const list = byItem.get(itemId) ?? []
    const has = (type: EventType) => list.some((e) => e.type === type)
    const partnerHandover = list.find((e) => e.type === 'handover.recorded' && e.partner_route === true)
    const otherHandover = list.find((e) => e.type === 'handover.recorded' && e.partner_route !== true)
    let outcome: OutcomeCountId = 'C6'
    let handover: ReportingEvent | undefined
    if (captured.has('C4') && has('item.check_failed')) outcome = 'C4'
    else if (captured.has('C8') && partnerHandover) [outcome, handover] = ['C8', partnerHandover]
    else if (captured.has('C3') && otherHandover) [outcome, handover] = ['C3', otherHandover]
    else if (captured.has('C5') && (has('item.withdrawn') || has('item.expired') || has('handover.refused'))) outcome = 'C5'
    items.push({
      item_id: itemId,
      week: ukWeekStart(listing.occurred_at),
      zone_code: listing.zone_code,
      category: listing.category,
      material: listing.material,
      outcome,
      passed: captured.has('C2') && has('item.check_passed'),
      matched: captured.has('C7') && has('item.matched'),
      handover: handover?.channel ? { channel: handover.channel, partner_org_id: handover.partner_org_id } : null,
    })
  }
  return items
}

export function countItems(items: readonly ItemFacts[]): RawCounts {
  const counts = emptyCounts()
  for (const item of items) {
    counts.C1 += 1
    counts[item.outcome] += 1
    if (item.passed) counts.C2 += 1
    if (item.matched) counts.C7 += 1
  }
  return counts
}

export interface ReconcileOptions extends CohortOptions {
  /** The Monday of the listing week, as a date. */
  weekStart: string
}

/** The raw counts C1 to C8 of the listing week of one council. Never publish them. */
export function reconcile(events: readonly ReportingEvent[], options: ReconcileOptions): RawCounts {
  if (!isMonday(options.weekStart)) throw new RangeError(`A week starts on a Monday: ${options.weekStart}`)
  return countItems(cohortItems(events, options).filter((item) => item.week === options.weekStart))
}
