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
 * - A new revision that shows (as a value or a zero) a figure that an earlier
 *   revision of the week hid is refused, and nothing is written (fail
 *   closed). The build keeps those cells hidden (revision rule, build.ts);
 *   this is the last check.
 * - Self-audit (review 6 m-1): before anything is written, `auditLines` runs
 *   on `publishedLines` of the files (every line a reader can make from them,
 *   the category group lines included). A finding refuses the snapshot, and
 *   nothing is written (fail closed).
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  auditLines,
  SNAPSHOT_FILES,
  snapshotId,
  snapshotIndexPath,
  snapshotPath,
  type Manifest,
  type SnapshotIndex,
} from '@council/contracts'
import { figureCells, publishedLines, type SnapshotFiles } from './build'
import { readIndex, readSnapshot } from './history'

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

/** Throws when the new files show a figure that an earlier revision hid. */
function assertKeepsHidden(earlier: SnapshotFiles, files: SnapshotFiles, revision: number): void {
  const now = figureCells(files)
  for (const [id, was] of figureCells(earlier)) {
    if (was.state !== 'suppressed' && was.state !== 'partial_total') continue
    const c = now.get(id)
    if (c && (c.state === 'value' || c.state === 'zero')) {
      throw new Error(`Revision ${revision} would show ${id}, which revision ${earlier['manifest.json'].revision} hid: nothing is written`)
    }
  }
}

/** Throws when a reader of the files alone can find a hidden figure (or the files disagree with a line). */
export function assertSelfAudit(files: SnapshotFiles): void {
  const findings = auditLines(publishedLines(files), files['manifest.json'].suppression_k)
  if (findings.length > 0) {
    const f = findings[0]!
    throw new Error(`Self-audit: ${findings.length} finding(s), first ${f.id} ${f.reason} (${f.lines.join(', ')}): nothing is written`)
  }
}

const newestFirst = (a: SnapshotIndex['snapshots'][number], b: SnapshotIndex['snapshots'][number]): number =>
  a.week_start === b.week_start ? b.revision - a.revision : a.week_start < b.week_start ? 1 : -1

export function publishSnapshot(outDir: string, councilId: string, files: SnapshotFiles, index?: SnapshotIndex): PublishResult {
  const manifest = files['manifest.json']
  if (manifest.council.id !== councilId) throw new RangeError('The snapshot is of another council')
  assertSelfAudit(files)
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
    for (const s of sameWeek) assertKeepsHidden(readSnapshot(outDir, councilId, s.snapshot_id), files, revision)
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
