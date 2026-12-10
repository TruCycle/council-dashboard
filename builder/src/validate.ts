/**
 * Checks the input events. It never throws on bad input: each bad event is
 * rejected with a reason, and counted.
 */
import {
  ACTOR_CLASSES,
  EVENT_TYPES,
  EXCHANGE_CHANNELS,
  MATERIAL_TYPES,
  type ReportingEvent,
} from '@council/contracts'
import { isIsoUtc } from './time'

export interface RejectedEvent {
  event_id: string
  reason: string
}

export interface ValidationResult {
  valid: ReportingEvent[]
  rejected: RejectedEvent[]
}

export interface ValidateOptions {
  /** The councils of the configuration. An event of another council is rejected. */
  councilIds: readonly string[]
}

/** The same pattern as the safe id of the contract. */
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const MAX_TEXT = 200

const has = (list: readonly string[], value: unknown): boolean => typeof value === 'string' && list.includes(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT

/** Returns the reason why an event is bad, or null when it is good. */
function problem(event: Record<string, unknown>, councilIds: readonly string[]): string | null {
  if (!isText(event.event_id)) return 'event id missing'
  if (!has(EVENT_TYPES, event.type)) return 'bad type'
  if (!isIsoUtc(event.occurred_at)) return 'bad time'
  if (!has(councilIds, event.council_id)) return 'council not configured'
  if (event.zone_code !== null && !(typeof event.zone_code === 'string' && SAFE_ID.test(event.zone_code))) return 'bad zone code'
  if (event.type === 'flytipping.reported') {
    if (event.item_id !== null) return 'item id on a fly-tipping report'
  } else if (event.type === 'recycling_point.used') {
    // A drop at a recycling point can have no item.
    if (event.item_id !== null && !isText(event.item_id)) return 'bad item id'
  } else if (!isText(event.item_id)) {
    return 'item id missing'
  }
  if (!has(ACTOR_CLASSES, event.actor_class)) return 'bad actor class'
  if (event.channel !== undefined && !has(EXCHANGE_CHANNELS, event.channel)) return 'bad channel'
  if ((event.type === 'handover.recorded' || event.type === 'recycling_point.used') && event.channel === undefined) {
    return 'channel missing'
  }
  if (event.material !== undefined && !has(MATERIAL_TYPES, event.material)) return 'bad material'
  if (event.partner_route !== undefined && typeof event.partner_route !== 'boolean') return 'bad partner route'
  if (event.partner_org_id !== undefined && !isText(event.partner_org_id)) return 'bad partner id'
  if (event.category !== undefined && !isText(event.category)) return 'bad category'
  return null
}

/**
 * Splits events into valid and rejected ones. An event id is unique within a
 * council: a later event with the same council and id is a duplicate, and is
 * rejected (the first one counts, as in the independent pass of the fixtures).
 */
export function validateEvents(events: readonly unknown[], options: ValidateOptions): ValidationResult {
  const valid: ReportingEvent[] = []
  const rejected: RejectedEvent[] = []
  const seen = new Set<string>()
  for (const event of events) {
    if (typeof event !== 'object' || event === null || Array.isArray(event)) {
      rejected.push({ event_id: '', reason: 'not an object' })
      continue
    }
    const record = event as Record<string, unknown>
    const eventId = typeof record.event_id === 'string' ? record.event_id : ''
    if (typeof record.council_id === 'string' && eventId !== '') {
      // A council id holds no line break, so this key cannot collide.
      const key = `${record.council_id}\n${eventId}`
      if (seen.has(key)) {
        rejected.push({ event_id: eventId, reason: 'duplicate event id' })
        continue
      }
      seen.add(key)
    }
    const reason = problem(record, options.councilIds)
    if (reason === null) valid.push(event as ReportingEvent)
    else rejected.push({ event_id: eventId, reason })
  }
  return { valid, rejected }
}
