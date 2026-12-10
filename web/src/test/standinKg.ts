// STAND-IN data of silo KG (S5, S6, S7, S8, S16). Synthetic. Every name is
// invented. TEST DATA: only tests import it.
//
// It is the stand-in of silo KD with the parts that KD left empty: the flows
// by material, the weekly frequency, the bulky waste chain, and the ward
// boundaries. Every figure agrees with the stand-in:
// - p2p is C3 (97); b2c + b2b + recycling point is C8 (16 + 7 + 23 = 46);
// - the exchanges of this week are C3 + C8 (143), of the week before the
//   previous C3 + C8 (150 + 64 = 214);
// - the chain stages repeat C1, C3 + C8 and the fly-tipping reports.
// The flows table goes through `protectTable` of the contract.
import { cell, cellFromCount, EXCHANGE_CHANNELS, MATERIAL_TYPES, protectTable } from '@council/contracts'
import type { Cell, ExchangeChannel, Flows } from '@council/contracts'
import type { Boundary } from '../data/boundary'
import type { Showcase } from '../data/showcase'
import { standin } from './standin'

/** Raw exchanges: one row for each material, columns p2p, b2c, b2b, recycling point. */
export const FLOW_RAW: readonly (readonly number[])[] = [
  [30, 9, 0, 0], // furniture
  [18, 0, 7, 9], // electricals
  [3, 0, 0, 0], // textiles: suppressed
  [25, 7, 0, 8], // wood
  [12, 0, 0, 6], // metal
  [0, 0, 0, 0], // plastics
  [9, 0, 0, 0], // mixed
  [0, 0, 0, 0], // other
]

const table = protectTable(FLOW_RAW.map((row) => [...row]))

const flows: Flows = {
  by_channel: EXCHANGE_CHANNELS.map((channel, c) => ({ channel, exchanges: table.columnTotals[c] ?? cell.noFigure() })),
  by_material: MATERIAL_TYPES.map((material, r) => ({
    material,
    by_channel: Object.fromEntries(EXCHANGE_CHANNELS.map((ch, c) => [ch, table.cells[r]?.[c] ?? cell.noFigure()])) as Record<
      ExchangeChannel,
      Cell
    >,
    total: table.rowTotals[r] ?? cell.noFigure(),
  })),
  frequency: [
    { week_start: '2026-11-16', exchanges: cell.value(201) },
    { week_start: '2026-11-23', exchanges: cellFromCount(150 + 64) },
    { week_start: '2026-11-30', exchanges: cellFromCount(97 + 46) },
  ],
  // Contract 1.4: the stand-in has no item data, so one group holds every
  // category and every material with exchanges. Its lines are the lines of
  // the council (143 handed over, 97 p2p), so they add no figure.
  category_groups: [
    {
      categories: ['Furniture', 'Mattresses', 'Other bulky', 'Small electricals', 'White goods'],
      materials: ['furniture', 'electricals', 'textiles', 'wood', 'metal', 'mixed'],
      links: ['handed_over', 'p2p', 'partner_channels'],
    },
  ],
}

const base = structuredClone(standin)
const reportsThisWeek = base.flytipping.trend.at(-1)?.reports ?? cell.noFigure()

export const standinKg: Showcase = {
  ...base,
  flows,
  chain: {
    stages: [
      { id: 'offered', label: 'Offered for reuse', cell: base.overview.counts.C1, source: 'trucycle' },
      { id: 'reused_or_recycled', label: 'Reused or recycled via the app', cell: cellFromCount(97 + 46), source: 'trucycle' },
      { id: 'bulky_collections', label: 'Bulky collections booked', cell: cell.value(540), source: 'council_upload' },
      { id: 'flytipping_reports', label: 'Fly-tipping reports', cell: reportsThisWeek, source: 'trucycle' },
    ],
    patterns: [
      { id: 'weekend_listings', label: 'Listings made at the weekend', cell: cell.value(169) },
      { id: 'bulky_room_estates', label: 'Listings from estates with a bulky room', cell: cell.notCaptured() },
    ],
  },
}

/** Invented ward squares on a 4 by 2 grid, in a small box in the sea. */
export const standinBoundary: Boundary = {
  type: 'FeatureCollection',
  features: base.zones.zones.map((zone, n) => {
    const x = 0.6 + (n % 4) * 0.02
    const y = 49.9 - Math.floor(n / 4) * 0.012
    return {
      type: 'Feature',
      properties: { zone_code: zone.zone_code, name: zone.name },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [x, y],
            [x + 0.02, y],
            [x + 0.02, y + 0.012],
            [x, y + 0.012],
            [x, y],
          ],
        ],
      },
    }
  }),
}
