/**
 * The one council of the showcase. Every name is made up.
 * This file holds no data of another council: the web app can load it.
 */

export interface FixtureZone {
  zone_code: string
  name: string
}

export interface FixturePartner {
  partner_org_id: string
  /** A code name. Never the name of an organisation. */
  label: string
}

export interface FixtureCouncilOf<Id extends string> {
  id: Id
  name: string
  /** 12 wards, in the order of the boundary file. */
  zones: readonly FixtureZone[]
  partners: readonly FixturePartner[]
  /** Mean number of items listed in one week. */
  items_per_week: number
}

/** Ward codes `<letter>-w01` to `<letter>-w12`. */
export function wardList(letter: string, names: readonly string[]): FixtureZone[] {
  return names.map((name, i) => ({ zone_code: `${letter}-w${String(i + 1).padStart(2, '0')}`, name }))
}

export const COUNCIL_A: FixtureCouncilOf<'council-a'> = {
  id: 'council-a',
  name: 'Sample Borough Council',
  zones: wardList('a', [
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
}

/** The south-west corner of the made-up boundary box, in the sea. */
export const COUNCIL_A_BOUNDARY_ORIGIN: [lon: number, lat: number] = [0.5, 50.0]
