import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { snapshotIndexPath, snapshotPath, SNAPSHOT_FILES, type ReportingEvent, type SnapshotIndex } from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT, getDefaultEvents } from '@council/fixtures'
import { buildSnapshot, type BuildOptions } from './build'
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
