// The ward codes of a council, for the zone check of an upload (review 4
// minor 6). They come from the published boundary of the newest snapshot of
// the token council: `snapshots/<council>/index.json`, then
// `snapshots/<council>/<snapshot id>/boundary.geojson`, feature property
// `zone_code`. Only the token council is read.
import { isSafeId } from './config'
import { readLimited } from './bytes'
import { BOUNDARY_FILE, dataKey } from './paths'
import type { SnapshotStore } from './types'

const MAX_INDEX_BYTES = 1_048_576
const MAX_BOUNDARY_BYTES = 16 * 1_048_576

async function readJson(snapshots: SnapshotStore, key: string, limit: number): Promise<unknown> {
  const object = await snapshots.get(key)
  if (!object || !object.body) return null
  const bytes = await readLimited(object.body, limit)
  if (!bytes) return null
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
}

/**
 * The ward codes of the council, or null when they cannot be read (no
 * snapshot, no boundary, a bad file, no ward). Null never allows: the upload
 * answers 503.
 */
export async function readWardCodes(snapshots: SnapshotStore, council: string): Promise<string[] | null> {
  try {
    const index = await readJson(snapshots, dataKey(council, { kind: 'index' }), MAX_INDEX_BYTES)
    const list = (index as { snapshots?: unknown } | null)?.snapshots
    if (!Array.isArray(list) || list.length === 0) return null
    // The index is newest first (contract: SnapshotIndex).
    const snapshotId = (list[0] as { snapshot_id?: unknown } | null)?.snapshot_id
    if (typeof snapshotId !== 'string' || !isSafeId(snapshotId)) return null
    const boundary = await readJson(snapshots, dataKey(council, { kind: 'file', snapshotId, file: BOUNDARY_FILE }), MAX_BOUNDARY_BYTES)
    const features = (boundary as { features?: unknown } | null)?.features
    if (!Array.isArray(features)) return null
    const codes = new Set<string>()
    for (const feature of features) {
      const code = (feature as { properties?: { zone_code?: unknown } } | null)?.properties?.zone_code
      if (typeof code === 'string' && isSafeId(code)) codes.add(code)
    }
    return codes.size > 0 ? [...codes] : null
  } catch {
    return null
  }
}
