/**
 * Three invented councils. Every name is made up.
 * No council, ward or partner here is a real organisation or place.
 */
import { COUNCIL_A, wardList, type FixtureCouncilOf } from './council-a'

/** Appears in council-b data only. Isolation tests search other councils for it. */
export const CANARY = 'CANARY-COUNCIL-B-7f3a'

export type { FixturePartner, FixtureZone } from './council-a'

export const COUNCIL_IDS = ['council-a', 'council-b', 'council-c'] as const
export type CouncilId = (typeof COUNCIL_IDS)[number]

export type FixtureCouncil = FixtureCouncilOf<CouncilId>

export const COUNCILS: readonly FixtureCouncil[] = [
  COUNCIL_A,
  {
    id: 'council-b',
    name: 'Example City Council',
    zones: wardList('b', [
      'Maple Quay',
      'Nettle Bank',
      'Otter Weir',
      'Pebble Court',
      'Quill Meadow',
      'Russet Gate',
      'Sorrel Heath',
      'Thistle Yard',
      'Umber Cross',
      'Violet Fold',
      'Wren Paddock',
      `Yarrow End ${CANARY}`,
    ]),
    partners: [
      { partner_org_id: 'org-b-01', label: 'Partner · Pale Finch' },
      { partner_org_id: 'org-b-02', label: 'Partner · Slate Hare' },
      { partner_org_id: CANARY, label: `Partner · ${CANARY}` },
    ],
    items_per_week: 240,
  },
  {
    id: 'council-c',
    name: 'Demo District Council',
    zones: wardList('c', [
      'Amber Croft',
      'Birch Landing',
      'Clover Stile',
      'Drift Common',
      'Elder Slip',
      'Flint Orchard',
      'Gorse Lane',
      'Heron Garth',
      'Ivy Terrace',
      'Jasper Mill',
      'Kite Warren',
      'Linden Chase',
    ]),
    partners: [
      { partner_org_id: 'org-c-01', label: 'Partner · Grey Lark' },
      { partner_org_id: 'org-c-02', label: 'Partner · Moss Stoat' },
    ],
    items_per_week: 110,
  },
]

export function councilById(id: string): FixtureCouncil {
  const council = COUNCILS.find((c) => c.id === id)
  if (!council) throw new RangeError(`Not a fixture council: ${JSON.stringify(id)}`)
  return council
}

/** The item types of the sample screens. Used as `category` on events. */
export const ITEM_CATEGORIES = [
  'Furniture',
  'White goods',
  'Small electricals',
  'Mattresses',
  'Other bulky',
] as const
export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

// ---------------------------------------------------------------------------
// Weeks
// ---------------------------------------------------------------------------

/** The Monday of the newest listing week. */
export const LAST_WEEK_START = '2026-11-30'
export const DEFAULT_WEEKS = 6
/**
 * The oldest week starts on 2026-10-26, the day after UK clocks go back.
 * So Monday 00:00 Europe/London is Monday 00:00 UTC for every generated week.
 * `edgeEvents` has the summer-time cases.
 */
export const MAX_WEEKS = 6

export const DAY_MS = 86_400_000
export const WEEK_MS = 7 * DAY_MS

/** The Mondays of the listing weeks, oldest first, ending in LAST_WEEK_START. */
export function weekStarts(weeks: number = DEFAULT_WEEKS): string[] {
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) {
    throw new RangeError(`weeks must be a whole number from 1 to ${MAX_WEEKS}: ${weeks}`)
  }
  const last = Date.parse(`${LAST_WEEK_START}T00:00:00Z`)
  return Array.from({ length: weeks }, (_, i) =>
    new Date(last - (weeks - 1 - i) * WEEK_MS).toISOString().slice(0, 10),
  )
}
