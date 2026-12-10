// The zone filter of the data screens with a ward breakdown (S2, S7, S8,
// S17). It uses the published ward list of zones.json only, and it only
// changes which rows a table shows. It never adds figures: a filtered table
// has no total row, so no new total can be made from the rows that are shown.
import type { Zones } from '@council/contracts'
import type { PickerOption } from './Picker'

/** The value of "All zones": every row is shown. */
export const ALL_ZONES = 'all'
/** The value of "Area not known": events with no ward. Shown in tables only. */
export const AREA_NOT_KNOWN = 'area-not-known'

/** "All zones", each published ward in the order of the file, then "Area not known". */
export function zoneOptions(zones: Zones): PickerOption[] {
  return [
    { value: ALL_ZONES, label: 'All zones' },
    ...zones.zones.map((z) => ({ value: z.zone_code, label: z.name })),
    { value: AREA_NOT_KNOWN, label: 'Area not known' },
  ]
}

/**
 * The rows that the filter shows. `key` gives the zone of a row: a zone code,
 * AREA_NOT_KNOWN, or null for a row that is not a ward.
 */
export function filterZoneRows<Row>(rows: readonly Row[], zone: string, key: (row: Row) => string | null): Row[] {
  return zone === ALL_ZONES ? [...rows] : rows.filter((row) => key(row) === zone)
}
