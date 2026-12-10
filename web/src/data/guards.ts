// The lines of figures that a reader sees together. Each line goes through
// `findRecoverableCells` of the contract. This file has no suppression rule
// of its own and does no arithmetic.
import { findRecoverableCells, OUTCOME_COUNT_IDS } from '@council/contracts'
import type { Cell, Line, ZoneMeasure } from '@council/contracts'
import type { Showcase } from './showcase'

function isExact(c: Cell): boolean {
  return c.state === 'value' || c.state === 'zero'
}

function zoneParts(data: Showcase, measure: ZoneMeasure): Cell[] {
  return [...data.zones.zones.map((z) => z.measures[measure]), data.zones.unknown_area[measure]]
}

export type GuardedZoneColumn = 'listed' | 'handed_over'
const ZONE_LINE_NAME: Record<GuardedZoneColumn, string> = {
  listed: 'zones listed',
  handed_over: 'zones handed_over',
}

/**
 * The zone columns of S2 against the council counts of the overview. Every
 * ward of the data is a part, not only the rows on the screen.
 *
 * Listed: the wards and "Area not known" against C1.
 * Handed over: the same against C3 and C8. A reader can add two exact counts,
 * so the total is exact when both are exact. `findRecoverableCells` reads only
 * the state of a total, so C3 stands for the total and nothing is added here.
 * When C3 or C8 is not exact, the total is not known and the line is skipped.
 */
export function zoneLines(data: Showcase): Line[] {
  const { counts } = data.overview
  const lines: Line[] = [{ name: ZONE_LINE_NAME.listed, parts: zoneParts(data, 'listed'), total: counts.C1 }]
  if (isExact(counts.C3) && isExact(counts.C8)) {
    lines.push({ name: ZONE_LINE_NAME.handed_over, parts: zoneParts(data, 'handed_over'), total: counts.C3 })
  }
  return lines
}

/** The zone columns of S2 whose figures must not be shown. */
export function unsafeZoneColumns(data: Showcase): Set<GuardedZoneColumn> {
  const unsafe = findRecoverableCells(zoneLines(data))
  const columns = (Object.keys(ZONE_LINE_NAME) as GuardedZoneColumn[]).filter((c) => unsafe.includes(ZONE_LINE_NAME[c]))
  return new Set(columns)
}

/** Every line of a snapshot that the screens of silo KD show. For tests. */
export function showcaseLines(data: Showcase): Line[] {
  const { rows, total } = data.outcomes
  const lines: Line[] = []
  for (const row of [...rows, total]) {
    lines.push({ name: `outcomes row ${row.category}`, parts: OUTCOME_COUNT_IDS.map((id) => row.outcomes[id]), total: row.listed })
  }
  lines.push({ name: 'outcomes column listed', parts: rows.map((r) => r.listed), total: total.listed })
  for (const id of OUTCOME_COUNT_IDS) {
    lines.push({ name: `outcomes column ${id}`, parts: rows.map((r) => r.outcomes[id]), total: total.outcomes[id] })
  }
  lines.push(...zoneLines(data))
  const reports = data.flytipping.trend.at(-1)?.reports
  if (reports) {
    lines.push({ name: 'zones flytipping_reports', parts: zoneParts(data, 'flytipping_reports'), total: reports })
    lines.push({ name: 'flytipping by zone', parts: data.flytipping.reports_by_zone.map((z) => z.reports), total: reports })
  }
  return lines
}
