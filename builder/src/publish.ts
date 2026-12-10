/**
 * Writes a built snapshot to disk: `snapshots/<council>/<snapshot id>/<file>`
 * and `snapshots/<council>/index.json` (newest first).
 *
 * Snapshots are immutable. A folder that exists is never written again.
 * - Same week, same content as the newest revision: nothing is written.
 * - Same week, different content: a new revision (newest + 1), with a new
 *   snapshot id and a revision note.
 * "Content" is every file except the manifest times and ids and the builder
 * run facts, so a rebuild at a later time with the same figures is a no-op.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  SNAPSHOT_FILES,
  snapshotId,
  snapshotIndexPath,
  snapshotPath,
  type Manifest,
  type SnapshotIndex,
} from '@council/contracts'
import type { SnapshotFiles } from './build'

export interface PublishResult {
  status: 'written' | 'unchanged'
  snapshotId: string
  revision: number
}

/** The parts of a snapshot that a rebuild may change without a new revision. */
function content(files: SnapshotFiles): string {
  const m = files['manifest.json']
  const manifest = {
    contract_version: m.contract_version,
    council: m.council,
    week_start: m.week_start,
    method_version: m.method_version,
    boundary_version: m.boundary_version,
    suppression_k: m.suppression_k,
    synthetic: m.synthetic,
  }
  const rest = SNAPSHOT_FILES.filter((f) => f !== 'manifest.json' && f !== 'operations.json').map((f) => files[f])
  return JSON.stringify([manifest, rest, files['operations.json'].isolation_tests])
}

function readIndex(outDir: string, councilId: string): SnapshotIndex {
  const path = join(outDir, snapshotIndexPath(councilId))
  if (!existsSync(path)) return { council_id: councilId, snapshots: [] }
  const index = JSON.parse(readFileSync(path, 'utf8')) as SnapshotIndex
  if (index.council_id !== councilId || !Array.isArray(index.snapshots)) throw new Error(`Bad index of ${councilId}`)
  return index
}

function readSnapshot(outDir: string, councilId: string, id: string): SnapshotFiles {
  const files: Partial<Record<string, unknown>> = {}
  for (const file of SNAPSHOT_FILES) files[file] = JSON.parse(readFileSync(join(outDir, snapshotPath(councilId, id, file)), 'utf8'))
  return files as unknown as SnapshotFiles
}

const newestFirst = (a: SnapshotIndex['snapshots'][number], b: SnapshotIndex['snapshots'][number]): number =>
  a.week_start === b.week_start ? b.revision - a.revision : a.week_start < b.week_start ? 1 : -1

export function publishSnapshot(outDir: string, councilId: string, files: SnapshotFiles, index?: SnapshotIndex): PublishResult {
  const manifest = files['manifest.json']
  if (manifest.council.id !== councilId) throw new RangeError('The snapshot is of another council')
  const current = index ?? readIndex(outDir, councilId)
  if (current.council_id !== councilId) throw new RangeError('The index is of another council')

  const sameWeek = current.snapshots.filter((s) => s.week_start === manifest.week_start).sort(newestFirst)
  const newest = sameWeek[0]
  let revision = manifest.revision
  let note = manifest.revision_note
  if (newest) {
    if (existsSync(join(outDir, snapshotPath(councilId, newest.snapshot_id, 'manifest.json')))) {
      const old = readSnapshot(outDir, councilId, newest.snapshot_id)
      if (content(old) === content(files)) return { status: 'unchanged', snapshotId: newest.snapshot_id, revision: newest.revision }
    }
    revision = newest.revision + 1
    note ??= `Revision ${revision}: rebuilt with events up to ${manifest.cutoff_at}. Figures changed since revision ${newest.revision}.`
  }

  const id = snapshotId(manifest.week_start, revision)
  const stamped: Manifest = { ...manifest, snapshot_id: id, revision, ...(note ? { revision_note: note } : {}) }
  const finalDir = join(outDir, dirname(snapshotPath(councilId, id, 'manifest.json')))
  if (existsSync(finalDir)) throw new Error(`Snapshot ${councilId}/${id} exists: snapshots are never overwritten`)

  // Write to a new folder next to it, then rename: a reader never sees half a snapshot.
  const tempDir = `${finalDir}.partial`
  rmSync(tempDir, { recursive: true, force: true })
  mkdirSync(tempDir, { recursive: true })
  for (const file of SNAPSHOT_FILES) {
    const body = file === 'manifest.json' ? stamped : files[file]
    writeFileSync(join(tempDir, file), `${JSON.stringify(body)}\n`, { flag: 'wx' })
  }
  renameSync(tempDir, finalDir)

  const next: SnapshotIndex = {
    council_id: councilId,
    snapshots: [
      ...current.snapshots.filter((s) => s.snapshot_id !== id),
      { snapshot_id: id, week_start: manifest.week_start, revision, published_at: manifest.published_at },
    ].sort(newestFirst),
  }
  const indexPath = join(outDir, snapshotIndexPath(councilId))
  writeFileSync(`${indexPath}.partial`, `${JSON.stringify(next)}\n`)
  renameSync(`${indexPath}.partial`, indexPath)
  return { status: 'written', snapshotId: id, revision }
}
