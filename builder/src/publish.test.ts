import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { auditLines, cell, snapshotIndexPath, snapshotPath, SNAPSHOT_FILES, type ReportingEvent, type SnapshotIndex } from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT, getDefaultEvents } from '@council/fixtures'
import { buildSnapshot, publishedLines, type BuildOptions, type SnapshotFiles } from './build'
import { publishSnapshot } from './publish'
import { METHOD_V1_CAPTURED } from './reconcile'

const made: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'council-builder-'))
  made.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

const base: BuildOptions = {
  councilId: 'council-a',
  weekStart: '2026-11-30',
  cutoffAt: DEFAULT_CUTOFF_AT,
  publishedAt: '2026-12-07T06:00:00Z',
  nextSnapshotAt: '2026-12-14T06:00:00Z',
  revision: 1,
  methodVersion: 'v1',
  boundaryVersion: 'v1',
  councils: COUNCILS,
  captured: METHOD_V1_CAPTURED,
}

const own = getDefaultEvents().filter((e) => e.council_id === 'council-a')
const readJson = (dir: string, path: string): unknown => JSON.parse(readFileSync(join(dir, path), 'utf8'))

describe('publishSnapshot', () => {
  it('writes every file and the index, at the contract paths', () => {
    const out = tempDir()
    const result = publishSnapshot(out, 'council-a', buildSnapshot(own, base))
    expect(result).toMatchObject({ status: 'written', snapshotId: '2026-11-30-r1', revision: 1 })
    for (const file of SNAPSHOT_FILES) expect(existsSync(join(out, snapshotPath('council-a', '2026-11-30-r1', file)))).toBe(true)
    expect(readJson(out, snapshotIndexPath('council-a'))).toEqual({
      council_id: 'council-a',
      snapshots: [{ snapshot_id: '2026-11-30-r1', week_start: '2026-11-30', revision: 1, published_at: '2026-12-07T06:00:00Z' }],
    })
  })

  it('does nothing for a rebuild with the same content', () => {
    const out = tempDir()
    publishSnapshot(out, 'council-a', buildSnapshot(own, base))
    const again = publishSnapshot(out, 'council-a', buildSnapshot(own, { ...base, publishedAt: '2026-12-08T06:00:00Z', cutoffAt: '2026-12-08T00:00:00Z' }))
    expect(again).toMatchObject({ status: 'unchanged', snapshotId: '2026-11-30-r1', revision: 1 })
    expect((readJson(out, snapshotIndexPath('council-a')) as SnapshotIndex).snapshots).toHaveLength(1)
  })

  it('makes revision 2, with a new id and a note, when a late event changes the week', () => {
    const out = tempDir()
    const captured: BuildOptions['captured'] = ['C1', 'C3', 'C4', 'C6', 'C7', 'C8']
    publishSnapshot(out, 'council-a', buildSnapshot(own, { ...base, captured }))
    const r1 = snapshotPath('council-a', '2026-11-30-r1', 'overview.json')
    const before = readFileSync(join(out, r1), 'utf8')
    // A late failed check of an item of the week, after the first cut-off.
    const listed = own.find((e) => e.type === 'item.listed' && e.occurred_at.startsWith('2026-12-0'))!
    const late: ReportingEvent = { ...listed, event_id: 'late-1', type: 'item.check_failed', occurred_at: '2026-12-07T10:00:00Z' }
    const rebuilt = buildSnapshot([...own, late], { ...base, captured, cutoffAt: '2026-12-08T00:00:00Z', publishedAt: '2026-12-08T06:00:00Z' })
    const result = publishSnapshot(out, 'council-a', rebuilt)
    expect(result).toMatchObject({ status: 'written', snapshotId: '2026-11-30-r2', revision: 2 })
    const manifest = readJson(out, snapshotPath('council-a', '2026-11-30-r2', 'manifest.json')) as { revision: number; snapshot_id: string; revision_note?: string }
    expect(manifest.revision).toBe(2)
    expect(manifest.snapshot_id).toBe('2026-11-30-r2')
    expect(manifest.revision_note).toMatch(/2026-12-08T00:00:00Z/)
    const index = readJson(out, snapshotIndexPath('council-a')) as SnapshotIndex
    expect(index.snapshots.map((s) => s.snapshot_id)).toEqual(['2026-11-30-r2', '2026-11-30-r1'])
    // Revision 1 is not changed.
    expect(readFileSync(join(out, r1), 'utf8')).toBe(before)
  })

  it('keeps the index newest first over several weeks', () => {
    const out = tempDir()
    publishSnapshot(out, 'council-a', buildSnapshot(own, base))
    publishSnapshot(out, 'council-a', buildSnapshot(own, { ...base, weekStart: '2026-11-23', cutoffAt: '2026-11-30T00:00:00Z', publishedAt: '2026-11-30T06:00:00Z' }))
    const index = readJson(out, snapshotIndexPath('council-a')) as SnapshotIndex
    expect(index.snapshots.map((s) => s.week_start)).toEqual(['2026-11-30', '2026-11-23'])
  })

  it('refuses to overwrite a snapshot folder that the index does not know', () => {
    const out = tempDir()
    const dir = join(out, 'snapshots/council-a/2026-11-30-r1')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'manifest.json'), '{}')
    expect(() => publishSnapshot(out, 'council-a', buildSnapshot(own, base))).toThrow(/exists/)
    expect(readFileSync(join(dir, 'manifest.json'), 'utf8')).toBe('{}')
  })

  it('refuses the files of another council', () => {
    const out = tempDir()
    expect(() => publishSnapshot(out, 'council-b', buildSnapshot(own, base))).toThrow(RangeError)
  })

  it('uses the index that the caller gives', () => {
    const out = tempDir()
    const index: SnapshotIndex = {
      council_id: 'council-a',
      snapshots: [{ snapshot_id: '2026-11-23-r1', week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' }],
    }
    publishSnapshot(out, 'council-a', buildSnapshot(own, base), index)
    expect((readJson(out, snapshotIndexPath('council-a')) as SnapshotIndex).snapshots.map((s) => s.snapshot_id)).toEqual([
      '2026-11-30-r1',
      '2026-11-23-r1',
    ])
  })
})

describe('publishSnapshot: self-audit before any write (review 6 m-1)', () => {
  /** Synthetic items of council-a, ward a-w01: `n` handed over p2p, or listed only. */
  let serial = 0
  const items = (n: number, category: string, material: ReportingEvent['material'], handedOver = true): ReportingEvent[] =>
    Array.from({ length: n }, () => {
      serial += 1
      const item = { council_id: 'council-a', zone_code: 'a-w01', item_id: `m1-${serial}`, actor_class: 'resident' as const, material, category }
      const listed: ReportingEvent = { ...item, event_id: `m1-${serial}-l`, type: 'item.listed', occurred_at: '2026-12-01T09:00:00Z' }
      const handover: ReportingEvent = { ...item, event_id: `m1-${serial}-h`, type: 'handover.recorded', occurred_at: '2026-12-01T12:00:00Z', channel: 'p2p', partner_route: false }
      return handedOver ? [listed, handover] : [listed]
    }).flat()
  // Category groups: Furniture (wood); Mattresses (textiles); Other bulky + Small electricals (electricals, plastics, other).
  const events = [
    ...items(30, 'Furniture', 'wood'),
    ...items(4, 'Mattresses', 'textiles'),
    ...items(25, 'Small electricals', 'electricals'),
    ...items(1, 'Other bulky', 'electricals'),
    ...items(2, 'Other bulky', 'other'),
    ...items(3, 'Other bulky', 'plastics'),
    ...items(15, 'Furniture', 'wood', false),
  ]

  /**
   * A leaky output: the textiles flows (4) shown. The category group
   * Mattresses = textiles then gives Mattresses C3 (4) away. A builder whose
   * plan left out the group lines could publish such a file.
   */
  function leaky(): SnapshotFiles {
    const files = structuredClone(buildSnapshot(events, base))
    const textiles = files['flows.json'].by_material.find((m) => m.material === 'textiles')!
    textiles.total = cell.value(4)
    textiles.by_channel.p2p = cell.value(4)
    return files
  }

  it('the built output passes the self-audit and is written', () => {
    const files = buildSnapshot(events, base)
    expect(auditLines(publishedLines(files), files['manifest.json'].suppression_k)).toEqual([])
    expect(publishSnapshot(tempDir(), 'council-a', files).status).toBe('written')
  })

  it('the injected output leaks: a category group line pins Mattresses C3', () => {
    const files = leaky()
    expect(files['flows.json'].category_groups?.map((g) => [g.categories, g.materials])).toContainEqual([['Mattresses'], ['textiles']])
    const findings = auditLines(publishedLines(files), files['manifest.json'].suppression_k)
    const mattresses = findings.find((f) => f.id === 'outcomes:Mattresses:C3')
    expect(mattresses).toMatchObject({ reason: 'pinned', lower: 4, upper: 4 })
    expect(mattresses!.lines.some((l) => l.startsWith('group '))).toBe(true)
  })

  it('refuses a leaky output and writes nothing: no folder, no file, no index', () => {
    const out = tempDir()
    expect(() => publishSnapshot(out, 'council-a', leaky())).toThrow(/Self-audit: .*nothing is written/)
    expect(existsSync(join(out, 'snapshots'))).toBe(false)
    expect(existsSync(join(out, snapshotIndexPath('council-a')))).toBe(false)
  })

  it('refuses a leaky revision and keeps the earlier revision and the index as they were', () => {
    const out = tempDir()
    publishSnapshot(out, 'council-a', buildSnapshot(events, base))
    const index = readFileSync(join(out, snapshotIndexPath('council-a')), 'utf8')
    expect(() => publishSnapshot(out, 'council-a', leaky())).toThrow(/Self-audit/)
    expect(readFileSync(join(out, snapshotIndexPath('council-a')), 'utf8')).toBe(index)
    expect(existsSync(join(out, snapshotPath('council-a', '2026-11-30-r2', 'manifest.json')))).toBe(false)
    expect(existsSync(join(out, `${snapshotPath('council-a', '2026-11-30-r2', 'manifest.json').replace(/\/manifest\.json$/, '')}.partial`))).toBe(false)
  })
})


describe('publishSnapshot: a leak that only a category group line finds (review 7 m-3)', () => {
  /**
   * A small synthetic week of council-a, ward a-w01, found by a deterministic
   * search. Each entry is (category, material, channel, items handed over).
   * 5 more Furniture items are listed only. The builder hides the textiles
   * total (9).
   */
  const SPEC: [string, ReportingEvent['material'], NonNullable<ReportingEvent['channel']>, number][] = [
    ['Furniture', 'textiles', 'b2b', 2],
    ['Furniture', 'textiles', 'p2p', 7],
    ['Other bulky', 'electricals', 'b2c', 19],
    ['Small electricals', 'furniture', 'p2p', 26],
  ]
  let serial = 0
  const item = (category: string, material: ReportingEvent['material'], channel: ReportingEvent['channel'] | null): ReportingEvent[] => {
    serial += 1
    const it = { council_id: 'council-a', zone_code: 'a-w01', item_id: `m3-${serial}`, actor_class: 'resident' as const, material, category }
    const listed: ReportingEvent = { ...it, event_id: `m3-${serial}-l`, type: 'item.listed', occurred_at: '2026-12-01T09:00:00Z' }
    if (!channel) return [listed]
    return [listed, { ...it, event_id: `m3-${serial}-h`, type: 'handover.recorded', occurred_at: '2026-12-01T12:00:00Z', channel, partner_route: channel !== 'p2p' }]
  }
  const events = [
    ...SPEC.flatMap(([category, material, channel, n]) => Array.from({ length: n }, () => item(category, material, channel)).flat()),
    ...Array.from({ length: 5 }, () => item('Furniture', 'wood', null)).flat(),
  ]
  const k = 5

  /** The built output with the hidden textiles total shown as its true value, 9 (k or more). */
  function revealed(): SnapshotFiles {
    const files = structuredClone(buildSnapshot(events, base))
    const textiles = files['flows.json'].by_material.find((m) => m.material === 'textiles')!
    expect(textiles.total.state).toBe('suppressed')
    textiles.total = cell.value(9)
    return files
  }

  it('the built output passes the self-audit and is written', () => {
    const files = buildSnapshot(events, base)
    expect(files['manifest.json'].suppression_k).toBe(k)
    expect(auditLines(publishedLines(files), k)).toEqual([])
    expect(publishSnapshot(tempDir(), 'council-a', files).status).toBe('written')
  })

  it('the shown value is k or more, and only a group line pins a hidden figure (Furniture listed = 14)', () => {
    const lines = publishedLines(revealed())
    // Without the category group lines, a reader finds nothing.
    expect(auditLines(lines.filter((l) => !l.name.startsWith('group ')), k)).toEqual([])
    const findings = auditLines(lines, k)
    const pinned = findings.find((f) => f.id === 'outcomes:Furniture:listed')
    expect(pinned).toMatchObject({ reason: 'pinned', lower: 14, upper: 14 })
    expect(pinned!.lower).toBeGreaterThanOrEqual(k)
    expect(findings).toHaveLength(1)
  })

  it('refuses that output and writes nothing (kills mutant M2: a self-audit without the group lines)', () => {
    const out = tempDir()
    expect(() => publishSnapshot(out, 'council-a', revealed())).toThrow(/Self-audit: .*nothing is written/)
    expect(existsSync(join(out, 'snapshots'))).toBe(false)
  })
})
