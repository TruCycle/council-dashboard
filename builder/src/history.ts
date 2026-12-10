/**
 * Reads the published snapshots of one council that a new build must agree
 * with (the history and revision rules of build.ts).
 *
 * - Earlier weeks: the three weeks before the week that is built. For each,
 *   the newest revision that the published index names. If its folder is not
 *   in the output folder, the week has no snapshot (its figures are
 *   `no_figure`). An older revision is never used in its place: the newest
 *   may hide more.
 * - Revisions: every revision of the week that is built, oldest first. Each
 *   must be readable: a revision that cannot be read cannot be kept, so the
 *   build fails closed.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SNAPSHOT_FILES, snapshotIndexPath, snapshotPath, type SnapshotIndex } from '@council/contracts'
import type { History, SnapshotFiles } from './build'
import { addDays } from './time'

/** The published index of a council, or an empty index. */
export function readIndex(outDir: string, councilId: string): SnapshotIndex {
  const path = join(outDir, snapshotIndexPath(councilId))
  if (!existsSync(path)) return { council_id: councilId, snapshots: [] }
  const index = JSON.parse(readFileSync(path, 'utf8')) as SnapshotIndex
  if (index.council_id !== councilId || !Array.isArray(index.snapshots)) throw new Error(`Bad index of ${councilId}`)
  return index
}

/** True when the folder of a snapshot is in the output folder (its manifest is there). */
export function snapshotExists(outDir: string, councilId: string, id: string): boolean {
  return existsSync(join(outDir, snapshotPath(councilId, id, 'manifest.json')))
}

/** Reads every file of a snapshot. Throws when a file is missing or is not of this snapshot. */
export function readSnapshot(outDir: string, councilId: string, id: string): SnapshotFiles {
  const files: Partial<Record<string, unknown>> = {}
  for (const file of SNAPSHOT_FILES) files[file] = JSON.parse(readFileSync(join(outDir, snapshotPath(councilId, id, file)), 'utf8'))
  const snapshot = files as unknown as SnapshotFiles
  const m = snapshot['manifest.json']
  if (m.council.id !== councilId || m.snapshot_id !== id) throw new Error(`Snapshot ${councilId}/${id}: the manifest is of another snapshot`)
  return snapshot
}

export function readHistory(outDir: string, councilId: string, weekStart: string): History {
  const index = readIndex(outDir, councilId)
  const weeks: Record<string, SnapshotFiles> = {}
  for (const e of [addDays(weekStart, -21), addDays(weekStart, -14), addDays(weekStart, -7)]) {
    const newest = index.snapshots.filter((s) => s.week_start === e).sort((a, b) => b.revision - a.revision)[0]
    if (newest && snapshotExists(outDir, councilId, newest.snapshot_id)) weeks[e] = readSnapshot(outDir, councilId, newest.snapshot_id)
  }
  const revisions = index.snapshots
    .filter((s) => s.week_start === weekStart)
    .sort((a, b) => a.revision - b.revision)
    .map((s) => readSnapshot(outDir, councilId, s.snapshot_id))
  return { weeks, revisions }
}
