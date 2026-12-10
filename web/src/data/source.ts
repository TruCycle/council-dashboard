// The one place where the web app gets its data, and the only network code
// of the web app. It only reads.
//
// It reads the PUBLISHED snapshot files over HTTP:
//   GET <base>data/index.json                  the list of snapshots, newest first
//   GET <base>data/<snapshot id>/<file>        the 12 files of SNAPSHOT_FILES
// The path never names a council. In a deployment the Worker maps `/data/` to
// the folder of the council of the verified token. In a local build the files
// are in web/public/data (written by `npm run build:snapshots`).
//
// The web app does NOT import the fixtures package: it makes its cells from
// raw counts, and an import would put those raw counts in the bundle.
import { SNAPSHOT_FILES } from '@council/contracts'
import type { SnapshotFile } from '@council/contracts'
import { assertSafeSnapshotId, assertSnapshot, SnapshotError } from './assertSnapshot'
import type { Showcase } from './showcase'

export type { Showcase } from './showcase'
export { SnapshotError, SNAPSHOT_KEYS } from './assertSnapshot'

function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}`
}

/** Reads one JSON file. A reply that is not 2xx, or not JSON, is an error. */
async function readJson(path: string, signal?: AbortSignal): Promise<unknown> {
  // No request method is set: the default is GET. No body is ever sent.
  const response = await fetch(dataUrl(path), {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw new SnapshotError(`${path}: the server answered ${response.status}`)
  try {
    return (await response.json()) as unknown
  } catch (error) {
    if (signal?.aborted) throw error
    throw new SnapshotError(`${path}: the file is not JSON`)
  }
}

function newestSnapshotId(index: unknown): string {
  const snapshots = (index as { snapshots?: unknown } | null)?.snapshots
  if (!Array.isArray(snapshots) || snapshots.length === 0) throw new SnapshotError('index.json: no snapshot is published')
  // The index is newest first (contract: SnapshotIndex).
  const id = (snapshots[0] as { snapshot_id?: unknown } | null)?.snapshot_id
  assertSafeSnapshotId(id)
  return id
}

/**
 * Loads the newest published snapshot. `signal` cancels the requests, for
 * example when the user moves to another screen. A file that fails the
 * checks of `assertSnapshot` rejects with a SnapshotError.
 */
export async function loadShowcase(signal?: AbortSignal): Promise<Showcase> {
  const id = newestSnapshotId(await readJson('index.json', signal))
  signal?.throwIfAborted()
  const contents = await Promise.all(SNAPSHOT_FILES.map((file) => readJson(`${id}/${file}`, signal)))
  const files = Object.fromEntries(SNAPSHOT_FILES.map((file, i) => [file, contents[i]])) as Record<SnapshotFile, unknown>
  return assertSnapshot(id, files)
}
