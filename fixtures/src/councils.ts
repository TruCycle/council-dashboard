/**
 * Three invented councils. Every name is made up.
 * No council, ward or partner here is a real organisation or place.
 */

/** Appears in council-b data only. Isolation tests search other councils for it. */
export const CANARY = 'CANARY-COUNCIL-B-7f3a'

export const COUNCIL_IDS = ['council-a', 'council-b', 'council-c'] as const
export type CouncilId = (typeof COUNCIL_IDS)[number]

export interface FixtureZone {
  zone_code: string
  name: string
}

export interface FixturePartner {
  partner_org_id: string
  /** A code name. Never the name of an organisation. */
  label: string
}

export interface FixtureCouncil {
  id: CouncilId
  name: string
  /** 12 wards, in the order of the boundary file. */
  zones: readonly FixtureZone[]
  partners: readonly FixturePartner[]
  /** Mean number of items listed in one week. */
  items_per_week: number
}

function wards(letter: string, names: readonly string[]): FixtureZone[] {
  return names.map((name, i) => ({ zone_code: `${letter}-w${String(i + 1).padStart(2, '0')}`, name }))
}

export const COUNCILS: readonly FixtureCouncil[] = [
  {
    id: 'council-a',
    name: 'Sample Borough Council',
    zones: wards('a', [
      'Alder Green',
      'Brook Row',
      'Copper Lock',
      'Dapple Yard',
      'Ember Field',
      'Fern Hollow',
      'Gable Reach',
      'Hazel Steps',
      'Indigo Wharf',
      'Juniper Rise',
      'Kestrel Mews',
      'Lantern Park',
    ]),
    partners: [
      { partner_org_id: 'org-a-01', label: 'Partner · Amber Kite' },
      { partner_org_id: 'org-a-02', label: 'Partner · Blue Heron' },
      { partner_org_id: 'org-a-03', label: 'Partner · Copper Fox' },
      { partner_org_id: 'org-a-04', label: 'Partner · Dusk Wren' },
    ],
    items_per_week: 400,
  },
  {
    id: 'council-b',
    name: 'Example City Council',
    zones: wards('b', [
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
    zones: wards('c', [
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
 * So Monday 00:00 Europe/London is Monday 00:00 UTC for every fixture week.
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
