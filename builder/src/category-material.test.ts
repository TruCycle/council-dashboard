/**
 * Review 5 BLK-A: the outcomes table (by category) and the flows table (by
 * material) are linked, because the category of an item fixes (or narrows)
 * its material. A reader who knows the link learns, for each group of
 * categories whose items only have the materials of a group of materials:
 *   C3 + C8 of the categories = the flows of the materials,
 * and, where C3 is the p2p channel, C3 = p2p and C8 = b2c + b2b + recycling
 * point of the materials. The audit must use these lines.
 *
 * The lines here come from the TRUE data (the events), not from the files:
 * the connected parts of the category and material pairs of the handed-over
 * items of each week. A test reader also tries the map of the fixture
 * generator (the reviewer's guess, `--matmap`) where it holds.
 */
import { describe, expect, it } from 'vitest'
import {
  auditLines,
  cell,
  EXCHANGE_CHANNELS,
  MATERIAL_TYPES,
  type Cell,
  type Line,
  type MaterialType,
  type ReportingEvent,
} from '@council/contracts'
import { COUNCILS, generateEvents } from '@council/fixtures'
import type { SnapshotFiles } from './build'
import { cohortItems, METHOD_V1_CAPTURED, type ItemFacts } from './reconcile'
import { auditCouncil, buildWeeks, readerLines, snapshotsOf, summary } from './testing/reader'
import { addDays, ukMidnightUtc } from './time'

const NONE = cell.noFigure()
/** The fixture generator's map of category to material (fixtures/src/events.ts), as a reader may guess it. */
const GUESSED: Record<string, readonly MaterialType[]> = {
  Furniture: ['wood', 'furniture'],
  'White goods': ['metal'],
  'Small electricals': ['electricals'],
  Mattresses: ['textiles'],
  'Other bulky': ['mixed', 'plastics', 'other'],
}

/** The handed-over items of the week of a snapshot, from the events. */
function exchangedItems(events: readonly ReportingEvent[], councilId: string, week: string): ItemFacts[] {
  return cohortItems(events, { councilId, cutoffAt: ukMidnightUtc(addDays(week, 7)), captured: METHOD_V1_CAPTURED }).filter(
    (i) => i.week === week && (i.outcome === 'C3' || i.outcome === 'C8'),
  )
}

/** The connected parts of the category and material pairs (worked out here, not by the contract). */
function trueParts(items: readonly ItemFacts[]): { categories: string[]; materials: string[] }[] {
  const edges = items.map((i) => [`c ${i.category ?? 'Not known'}`, `m ${i.material ?? 'other'}`] as const)
  const parts: Set<string>[] = []
  for (const [a, b] of edges) {
    const hit = parts.filter((p) => p.has(a) || p.has(b))
    const merged = new Set<string>([a, b, ...hit.flatMap((p) => [...p])])
    for (const p of hit) parts.splice(parts.indexOf(p), 1)
    parts.push(merged)
  }
  return parts.map((p) => ({
    categories: [...p].filter((x) => x.startsWith('c ')).map((x) => x.slice(2)),
    materials: [...p].filter((x) => x.startsWith('m ')).map((x) => x.slice(2)),
  }))
}

/**
 * The lines that a reader who knows the true link has for one snapshot. The
 * ids are the ids of `readerLines` (`o <category> <count>`, `f <material>`,
 * `f <material> <channel>`), with the week.
 */
function linkLines(events: readonly ReportingEvent[], councilId: string) {
  return (files: SnapshotFiles): Line[] => {
    const w = files['manifest.json'].week_start
    const items = exchangedItems(events, councilId, w)
    const rows = new Map(files['outcomes.json'].rows.map((r) => [r.category, r]))
    const mats = new Map(files['flows.json'].by_material.map((m) => [m.material as string, m]))
    const lines: Line[] = []
    const both = (name: string, left: [string, Cell][], right: [string, Cell][], holds: boolean) => {
      if (!holds) return
      const total = `${name}@${w}`
      for (const [side, parts] of [['categories', left], ['materials', right]] as const) {
        lines.push({ name: `${name} ${side} @${w}`, parts: parts.map(([, c]) => c), partIds: parts.map(([id]) => `${id}@${w}`), total: NONE, totalId: total })
      }
    }
    const add = (key: string, categories: string[], materials: string[]) => {
      const inGroup = items.filter((i) => categories.includes(i.category ?? 'Not known'))
      const c3 = (c: string): [string, Cell] => [`o ${c} C3`, rows.get(c)!.outcomes.C3]
      const c8 = (c: string): [string, Cell] => [`o ${c} C8`, rows.get(c)!.outcomes.C8]
      const total = (m: string): [string, Cell] => [`f ${m}`, mats.get(m)!.total]
      const ch = (m: string, c: string): [string, Cell] => [`f ${m} ${c}`, mats.get(m)!.by_channel[c as 'p2p']]
      const handedOver = inGroup.length === items.filter((i) => materials.includes(i.material ?? 'other')).length
      both(`${key} handed over`, categories.flatMap((c) => [c3(c), c8(c)]), materials.map(total), handedOver)
      const p2p = inGroup.filter((i) => i.handover?.channel === 'p2p').length === inGroup.filter((i) => i.outcome === 'C3').length
      both(`${key} p2p`, categories.map(c3), materials.map((m) => ch(m, 'p2p')), handedOver && p2p)
      both(`${key} partner channels`, categories.map(c8), materials.flatMap((m) => EXCHANGE_CHANNELS.filter((c) => c !== 'p2p').map((c) => ch(m, c))), handedOver && p2p)
    }
    for (const part of trueParts(items)) add(`group ${part.categories.join('+')}`, part.categories, part.materials)
    // The reviewer's guess: only a line that holds in the true data can give a true figure.
    for (const [category, materials] of Object.entries(GUESSED)) {
      if (!rows.has(category)) continue
      const sum = (list: ItemFacts[]) => list.length
      const holds = sum(items.filter((i) => i.category === category)) === sum(items.filter((i) => materials.includes(i.material ?? 'other')))
      if (holds) both(`guess ${category} handed over`, [[`o ${category} C3`, rows.get(category)!.outcomes.C3], [`o ${category} C8`, rows.get(category)!.outcomes.C8]], materials.map((m) => [`f ${m}`, mats.get(m)!.total]), true)
    }
    return lines
  }
}

describe('review 5 BLK-A: the category of an item links outcomes and flows', () => {
  it('Repro B: fixtures, council-b, 2026-11-09 does not pin the textiles flows', async () => {
    const seed = 20261130 // DEFAULT_SEED of the fixtures
    const events = generateEvents(seed)
    const { out } = await buildWeeks(seed, ['council-b'], '2026-11-09')
    const files = snapshotsOf(out, 'council-b').find((f) => f['manifest.json'].week_start === '2026-11-09')
    expect(files, 'the week is published').toBeDefined()
    const links = linkLines(events, 'council-b')
    expect(links(files!).length).toBeGreaterThan(0)
    expect(auditLines([...readerLines(files!), ...links(files!)]).map(summary)).toEqual([])
    expect(auditCouncil(out, 'council-b', links).findings).toEqual([])
  }, 120_000)

  it('publishes the true groups of each week in flows.json (contract 1.4)', async () => {
    const seed = 20261130
    const events = generateEvents(seed)
    const { out } = await buildWeeks(seed, ['council-b'], '2026-11-09')
    for (const files of snapshotsOf(out, 'council-b')) {
      const w = files['manifest.json'].week_start
      const truth = trueParts(exchangedItems(events, 'council-b', w))
        .map((p) => ({ categories: [...p.categories].sort(), materials: MATERIAL_TYPES.filter((m) => p.materials.includes(m)) }))
        .sort((a, b) => (a.categories[0]! < b.categories[0]! ? -1 : 1))
      const published = (files['flows.json'].category_groups ?? []).map((g) => ({ categories: g.categories, materials: g.materials }))
      expect(published, w).toEqual(truth)
      for (const g of files['flows.json'].category_groups ?? []) expect(g.links, w).toContain('handed_over')
    }
  }, 120_000)

  // The 15:10 UK HANDOFF entry names these twelve seeds for the external audit.
  // The first three were already here. The other nine are the same reader.
  for (const seed of [4242, 512, 101, 2024, 23, 31337, 42, 7, 777, 9001, 99, 1]) {
    it(`seed ${seed}: no snapshot gives away a hidden figure through the category groups`, async () => {
      const events = generateEvents(seed)
      const { out } = await buildWeeks(seed, COUNCILS.map((c) => c.id))
      let snapshots = 0
      for (const c of COUNCILS) {
        const r = auditCouncil(out, c.id, linkLines(events, c.id))
        snapshots += r.snapshots
        expect(r.findings, `seed ${seed} ${c.id}`).toEqual([])
      }
      expect(snapshots, `seed ${seed}`).toBeGreaterThan(COUNCILS.length * 3)
    }, 300_000)
  }
})
