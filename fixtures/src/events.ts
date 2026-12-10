/**
 * The seeded generator of synthetic reporting events.
 * Same seed and options: same events. No clock, no Math.random, no network.
 */
import type { ExchangeChannel, MaterialType, OutcomeCountId, ReportingEvent } from '@council/contracts'
import {
  COUNCIL_IDS,
  councilById,
  DAY_MS,
  DEFAULT_WEEKS,
  ITEM_CATEGORIES,
  WEEK_MS,
  weekStarts,
  type CouncilId,
  type FixtureCouncil,
  type ItemCategory,
} from './councils'
import type { ExpectedTotals, RawCounts } from './expected-totals'
import { deriveSeed, mulberry32, type Rng } from './prng'

export interface GenerateOptions {
  /** Number of listing weeks, 1 to 6. The last week starts on 2026-11-30. Default 6. */
  weeks?: number
  /** Default: the three councils. */
  councils?: readonly CouncilId[]
}

const MATERIALS: Record<ItemCategory, readonly MaterialType[]> = {
  Furniture: ['wood', 'wood', 'furniture'],
  'White goods': ['metal'],
  'Small electricals': ['electricals'],
  Mattresses: ['textiles'],
  'Other bulky': ['mixed', 'plastics', 'other', 'mixed'],
}
const CATEGORY_WEIGHTS: readonly [ItemCategory, number][] = [
  ['Furniture', 0.45],
  ['White goods', 0.18],
  ['Small electricals', 0.15],
  ['Mattresses', 0.09],
  ['Other bulky', 0.13],
]
if (CATEGORY_WEIGHTS.length !== ITEM_CATEGORIES.length) throw new Error('Category weights are out of date')

type Draft = Omit<ReportingEvent, 'event_id' | 'occurred_at'> & { at: number; order: number }

function isoTime(ms: number): string {
  return new Date(ms).toISOString().replace('.000Z', 'Z')
}

function pickCategory(rng: Rng): ItemCategory {
  let r = rng.next()
  for (const [category, weight] of CATEGORY_WEIGHTS) {
    if (r < weight) return category
    r -= weight
  }
  return 'Other bulky'
}

/** Ward weights differ, so that small wards give small counts. */
function zoneWeights(rng: Rng, count: number): number[] {
  const raw = Array.from({ length: count }, (_, i) => (i % 5 === 4 ? 0.15 : 0.5 + rng.next() * 1.5))
  const sum = raw.reduce((a, b) => a + b, 0)
  return raw.map((w) => w / sum)
}

function pickZone(rng: Rng, council: FixtureCouncil, weights: readonly number[]): string | null {
  // About 2 in 100 events have no usable area.
  if (rng.chance(0.02)) return null
  let r = rng.next()
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i] ?? 0
    if (r < 0) return council.zones[i]?.zone_code ?? null
  }
  return council.zones.at(-1)?.zone_code ?? null
}

function generateCouncilWeek(
  seed: number,
  council: FixtureCouncil,
  week: string,
  counts: RawCounts,
): ReportingEvent[] {
  const rng = mulberry32(deriveSeed(seed, council.id, week))
  const letter = council.id.slice(-1)
  const weekTag = week.replaceAll('-', '')
  const start = Date.parse(`${week}T00:00:00Z`)
  const end = start + WEEK_MS
  const weights = zoneWeights(mulberry32(deriveSeed(seed, council.id, 'zones')), council.zones.length)
  const drafts: Draft[] = []
  let order = 0

  /**
   * A later time in the same week. It uses at most half of the time that is
   * left, so a chain of events always ends before the week does.
   */
  const later = (after: number, maxMs: number): number => {
    const room = Math.floor(Math.min(maxMs, (end - after) / 2) / 1000)
    return after + rng.int(1, Math.max(1, room)) * 1000
  }

  const itemCount = Math.round(council.items_per_week * (0.88 + rng.next() * 0.24))
  for (let n = 1; n <= itemCount; n++) {
    const item_id = `itm-${letter}-${weekTag}-${String(n).padStart(4, '0')}`
    const category = pickCategory(rng)
    const base = {
      council_id: council.id,
      zone_code: pickZone(rng, council, weights),
      item_id,
      material: rng.pick(MATERIALS[category]),
      category,
    }
    const lister = rng.chance(0.12) ? ('business' as const) : ('resident' as const)
    const add = (at: number, type: ReportingEvent['type'], extra: Partial<ReportingEvent> = {}) => {
      drafts.push({ ...base, actor_class: lister, ...extra, type, at, order: order++ })
    }
    const outcome = (id: OutcomeCountId) => {
      counts[id] += 1
    }

    // Listed in the first five days, so that later events fit in the week.
    const listedAt = start + rng.int(0, 5 * 86_400 - 1) * 1000
    add(listedAt, 'item.listed')
    counts.C1 += 1
    let t = listedAt

    const check = rng.next()
    if (check < 0.06) {
      // Outcome 1: the check failed. A later event does not change it.
      t = later(t, 30 * 60_000)
      add(t, 'item.check_failed')
      if (rng.chance(0.3)) add(later(t, DAY_MS), 'item.withdrawn')
      outcome('C4')
      continue
    }
    if (check < 0.86) {
      t = later(t, 30 * 60_000)
      add(t, 'item.check_passed')
      counts.C2 += 1
    }

    // A drop at a recycling point needs no taker.
    if (rng.chance(0.05)) {
      t = later(t, 2 * DAY_MS)
      const drop = { channel: 'recycling_point' as const, actor_class: 'resident' as const }
      add(t, 'handover.recorded', { ...drop, partner_route: true })
      add(t + 1000, 'recycling_point.used', drop)
      outcome('C8')
      continue
    }

    const matched = rng.chance(0.58)
    if (matched) {
      t = later(t, 1.5 * DAY_MS)
      add(t, 'item.matched')
      counts.C7 += 1
    }

    const r = rng.next()
    if (matched && r < 0.72) {
      // Some handovers follow a refusal. The handover is the outcome.
      if (rng.chance(0.06)) {
        t = later(t, DAY_MS)
        add(t, 'handover.refused')
      }
      t = later(t, 1.5 * DAY_MS)
      const route = rng.next()
      if (route < 0.68) {
        add(t, 'handover.recorded', { channel: 'p2p', actor_class: 'resident', partner_route: false })
        // A late expiry notice can follow a handover. The handover is the outcome.
        if (rng.chance(0.03)) add(later(t, DAY_MS), 'item.expired')
        outcome('C3')
      } else {
        const channel: ExchangeChannel = route < 0.9 ? 'b2c' : 'b2b'
        const partner = rng.pick(council.partners)
        add(t, 'handover.recorded', {
          channel,
          actor_class: channel === 'b2b' ? 'business' : 'partner',
          partner_org_id: partner.partner_org_id,
          partner_route: true,
        })
        outcome('C8')
      }
    } else if (matched && r < 0.8) {
      add(later(t, 1.5 * DAY_MS), 'handover.refused')
      outcome('C5')
    } else if (r < (matched ? 0.86 : 0.12)) {
      add(later(t, 2 * DAY_MS), 'item.withdrawn')
      outcome('C5')
    } else if (r < (matched ? 0.9 : 0.2)) {
      add(later(t, 2 * DAY_MS), 'item.expired')
      outcome('C5')
    } else {
      outcome('C6')
    }
  }

  // Events with no listed item: fly-tipping reports and other recycling point use.
  const reports = Math.round((council.items_per_week / 14) * (0.7 + rng.next() * 0.6))
  for (let n = 0; n < reports; n++) {
    drafts.push({
      type: 'flytipping.reported',
      at: start + rng.int(0, 7 * 86_400 - 1) * 1000,
      order: order++,
      council_id: council.id,
      zone_code: pickZone(rng, council, weights),
      item_id: null,
      actor_class: 'resident',
      category: rng.pick(ITEM_CATEGORIES),
    })
  }
  const drops = Math.round((council.items_per_week / 25) * (0.7 + rng.next() * 0.6))
  for (let n = 0; n < drops; n++) {
    drafts.push({
      type: 'recycling_point.used',
      at: start + rng.int(0, 7 * 86_400 - 1) * 1000,
      order: order++,
      council_id: council.id,
      zone_code: pickZone(rng, council, weights),
      item_id: null,
      actor_class: 'resident',
      channel: 'recycling_point',
      material: rng.pick(['textiles', 'electricals', 'metal', 'plastics'] as const),
    })
  }

  return drafts.map(({ at, order: n, ...event }) => ({
    event_id: `evt-${letter}-${weekTag}-${String(n + 1).padStart(5, '0')}`,
    occurred_at: isoTime(at),
    ...event,
  }))
}

/**
 * The events, and the counts that the generator intended for them.
 * The ledger is for the tests of `computeExpectedTotals`.
 */
export function generateEventsWithLedger(
  seed: number,
  options: GenerateOptions = {},
): { events: ReportingEvent[]; ledger: ExpectedTotals } {
  if (!Number.isInteger(seed)) throw new RangeError(`The seed must be a whole number: ${seed}`)
  const weeks = weekStarts(options.weeks ?? DEFAULT_WEEKS)
  const councils = (options.councils ?? COUNCIL_IDS).map(councilById)
  const events: ReportingEvent[] = []
  const ledger: ExpectedTotals = {}
  for (const council of councils) {
    const byWeek: Record<string, RawCounts> = (ledger[council.id] = {})
    for (const week of weeks) {
      const counts: RawCounts = { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0 }
      byWeek[week] = counts
      events.push(...generateCouncilWeek(seed, council, week, counts))
    }
  }
  events.sort((a, b) =>
    a.occurred_at === b.occurred_at
      ? a.event_id < b.event_id
        ? -1
        : 1
      : a.occurred_at < b.occurred_at
        ? -1
        : 1,
  )
  return { events, ledger }
}

/**
 * Synthetic events for the three councils, sorted by time.
 * Every event of an item is in the listing week of the item, so the totals
 * do not depend on the cut-off. `edgeEvents` has the cases that do.
 */
export function generateEvents(seed: number, options: GenerateOptions = {}): ReportingEvent[] {
  return generateEventsWithLedger(seed, options).events
}
