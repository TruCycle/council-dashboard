// Contract 1.4 in the screen guard (review 5 BLK-A). The category of an item
// can fix its material, so the outcomes table (S3) and the flows table (S5)
// are linked. The builder publishes the groups (`flows.category_groups`); the
// guard adds their lines. Synthetic data only: the showcase of silo KA and
// the stand-in of silo KG.
import { auditLines, cell, type CategoryGroup } from '@council/contracts'
import { showcase } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { standinKg } from '../test/standinKg'
import { assertSnapshot, COUNCIL_FILES, SNAPSHOT_KEYS, SnapshotError, type CouncilFile } from './assertSnapshot'
import { allScreenLines, categoryGroupLines, screenIsUnsafe, screenLines, type GuardedScreen } from './guards'
import type { Showcase } from './showcase'

const ALL: GuardedScreen[] = ['S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S16', 'S17']
const published = showcase as unknown as Showcase
const findings = (data: Showcase) => auditLines(allScreenLines(data)).map((f) => [f.id, f.reason, f.lower, f.upper])
const unsafeScreens = (data: Showcase) => ALL.filter((s) => screenIsUnsafe(data, s))
const all3: CategoryGroup['links'] = ['handed_over', 'p2p', 'partner_channels']

function changed(change: (data: Showcase) => void, from: Showcase = published): Showcase {
  const copy = structuredClone(from)
  change(copy)
  return copy
}

function filesOf(data: Showcase): Record<CouncilFile, unknown> {
  return Object.fromEntries(COUNCIL_FILES.map((f) => [f, (data as unknown as Record<string, unknown>)[SNAPSHOT_KEYS[f]]])) as Record<CouncilFile, unknown>
}
const check = (data: Showcase) => () => assertSnapshot(data.manifest.snapshot_id, filesOf(data))

/**
 * Repro A of review 5: the cells that the showcase published before contract
 * 1.4, with the groups of the fixture map. metal (28) - White goods C8 (17)
 * gives White goods C3 = 11; the group of Other bulky gives "other" = 3; the
 * p2p column gives textiles = 4; so Mattresses C3 = 4.
 */
const reproA = changed((d) => {
  const row = (name: string) => d.outcomes.rows.find((r) => r.category === name)!
  row('White goods').outcomes.C3 = cell.suppressed()
  row('White goods').listed = cell.value(74)
  row('Other bulky').outcomes.C3 = cell.value(16)
  row('Other bulky').listed = cell.value(51)
  const material = (name: string) => d.flows.by_material.find((m) => m.material === name)!
  material('metal').by_channel.p2p = cell.value(11)
  material('metal').total = cell.value(28)
  material('mixed').by_channel.p2p = cell.value(13)
  material('mixed').total = cell.value(19)
  d.flows.category_groups = [
    { categories: ['Furniture'], materials: ['furniture', 'wood'], links: all3 },
    { categories: ['Mattresses'], materials: ['textiles'], links: all3 },
    { categories: ['Other bulky'], materials: ['plastics', 'mixed', 'other'], links: all3 },
    { categories: ['Small electricals'], materials: ['electricals'], links: all3 },
    { categories: ['White goods'], materials: ['metal'], links: all3 },
  ]
})

describe('screen guard: category groups (contract 1.4)', () => {
  it('finds nothing in the published showcase and the stand-in, which have groups', () => {
    expect(published.flows.category_groups?.length).toBe(5)
    expect(findings(published)).toEqual([])
    expect(findings(standinKg)).toEqual([])
    expect(unsafeScreens(published)).toEqual([])
  })

  it('has two lines for each link of each group, on S3 and on S5', () => {
    const lines = categoryGroupLines(published)
    expect(lines).toHaveLength(5 * 3 * 2)
    const names = lines.map((l) => l.name)
    for (const screen of ['S3', 'S5'] as const) {
      expect(screenLines(published)[screen].map((l) => l.name)).toEqual(expect.arrayContaining(names))
    }
    const mattresses = lines.filter((l) => l.name.startsWith('category group 1 p2p'))
    expect(mattresses.map((l) => [l.partIds, l.totalId])).toEqual([
      [['outcomes 3 C3'], 'category group 1 p2p'],
      [['flows textiles p2p'], 'category group 1 p2p'],
    ])
  })

  it('Repro A: finds the pinned categories, and S3 and S5 show the error card', () => {
    const f = findings(reproA)
    expect(f).toEqual(expect.arrayContaining([['outcomes 1 C3', 'pinned', 11, 11], ['outcomes 3 C3', 'pinned', 4, 4]]))
    expect(unsafeScreens(reproA)).toEqual(expect.arrayContaining(['S3', 'S5']))
    // The same cells with no groups (a contract 1.3 file): no line links the tables.
    const old = changed((d) => delete d.flows.category_groups, reproA)
    expect(findings(old)).toEqual([])
  })

  it('accepts a 1.3 file with no groups, and refuses a 1.4 file with no groups', () => {
    const v13 = changed((d) => {
      d.manifest.contract_version = '1.3.0'
      delete d.flows.category_groups
    })
    expect(check(v13)).not.toThrow()
    expect(categoryGroupLines(v13)).toEqual([])
    expect(check(changed((d) => delete d.flows.category_groups))).toThrow(/category_groups is missing/)
  })

  it('refuses groups that name no row, name a row twice, have no handed_over link, or leave out a material with exchanges', () => {
    expect(check(published)).not.toThrow()
    const groups = (change: (g: CategoryGroup[]) => void) => changed((d) => change(d.flows.category_groups!))
    expect(check(groups((g) => (g[0]!.categories = ['Sofas'])))).toThrow(SnapshotError)
    expect(check(groups((g) => (g[0]!.materials = ['glass' as never])))).toThrow(SnapshotError)
    expect(check(groups((g) => g[1]!.materials.push('wood')))).toThrow(/twice/)
    expect(check(groups((g) => g[1]!.categories.push('Furniture')))).toThrow(/twice/)
    expect(check(groups((g) => (g[0]!.links = ['p2p'])))).toThrow(/handed_over/)
    expect(check(groups((g) => (g[0]!.links = ['handed_over', 'nearby' as never])))).toThrow(/link/)
    expect(check(groups((g) => g.splice(4, 1)))).toThrow(/no category group/)
    expect(check(groups((g) => (g[0]!.materials = ['wood'])))).toThrow(/no category group/)
    expect(check(groups((g) => ((g[0] as unknown as Record<string, unknown>).count = 3)))).toThrow(/category group is bad/)
  })
  // Review 6 SF-2: mutants WG6, WG10 and WG11 of assertSnapshot.
  // Groups of the showcase: 0 Furniture (furniture, wood), 1 Mattresses
  // (textiles), 2 Other bulky (mixed, other), 3 Small electricals
  // (electricals), 4 White goods (metal).
  const regroup = (change: (g: CategoryGroup[]) => void) => changed((d) => change(d.flows.category_groups!))

  it('refuses a 1.4 file that leaves out a category with a value (WG6)', () => {
    // White goods has C3 16 and C8 17. Its material stays in a group, so only the category check can see it.
    const row = published.outcomes.rows.find((r) => r.category === 'White goods')!
    expect(row.outcomes.C3.state).toBe('value')
    const data = regroup((g) => {
      g[3]!.materials.push('metal')
      g.splice(4, 1)
    })
    expect(check(data)).toThrow(/a category with handovers is in no category group/)
  })

  it('refuses a 1.4 file that leaves out a category whose C3 and C8 are hidden or zero (WG10)', () => {
    // Mattresses: C3 suppressed, C8 zero. A hidden count is not a zero.
    const row = published.outcomes.rows.find((r) => r.category === 'Mattresses')!
    expect([row.outcomes.C3.state, row.outcomes.C8.state]).toEqual(['suppressed', 'zero'])
    const data = regroup((g) => {
      g[0]!.materials.push('textiles')
      g.splice(1, 1)
    })
    expect(check(data)).toThrow(/a category with handovers is in no category group/)
    // Both counts suppressed: the same.
    const both = changed((d) => {
      d.outcomes.rows.find((r) => r.category === 'Mattresses')!.outcomes.C8 = cell.suppressed()
    }, data)
    expect(check(both)).toThrow(/a category with handovers is in no category group/)
  })

  it('refuses a 1.4 file that leaves out a material whose total is hidden (WG10)', () => {
    // textiles: total suppressed. Mattresses stays in a group, so only the material check can see it.
    expect(published.flows.by_material.find((m) => m.material === 'textiles')!.total.state).toBe('suppressed')
    const data = regroup((g) => {
      g[0]!.categories.push('Mattresses')
      g.splice(1, 1)
    })
    expect(check(data)).toThrow(/a material with exchanges is in no category group/)
  })

  it('refuses a group that names a category that is not a row of outcomes.json (WG11)', () => {
    // Every true category stays in its group: only the row check can see the unknown name.
    expect(check(regroup((g) => g[0]!.categories.push('Sofas')))).toThrow(/names a category that is not a row of outcomes.json/)
    expect(check(regroup((g) => g[2]!.categories.push(7 as never)))).toThrow(/names a category that is not a row of outcomes.json/)
  })
})
