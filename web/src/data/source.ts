// The one place where the web app gets its data, and the only network code
// of the web app. It only reads.
//
// It reads the PUBLISHED snapshot files over HTTP:
//   GET <base>data/index.json                  the list of snapshots, newest first
//   GET <base>data/<snapshot id>/<file>        the council files (COUNCIL_FILES)
//   GET <base>data/<snapshot id>/operations.json   staff only: the staff check
// The path never names a council. In a deployment the Worker maps `/data/` to
// the folder of the council of the verified token. In a local build the files
// are in web/public/data (written by `npm run build:snapshots`).
//
// The web app does NOT import the fixtures package: it makes its cells from
// raw counts, and an import would put those raw counts in the bundle.
import { isMonday } from '@council/contracts'
import type { Operations, SnapshotIndex } from '@council/contracts'
import { assertOperations, assertSafeSnapshotId, assertSnapshot, COUNCIL_FILES, SnapshotError, type CouncilFile } from './assertSnapshot'
import type { Showcase } from './showcase'

export type { Showcase } from './showcase'
export { COUNCIL_FILES, SnapshotError, SNAPSHOT_KEYS, STAFF_ONLY_FILES } from './assertSnapshot'

function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/${path}`
}

/**
 * The role hint header of the Worker on index.json (review 4 minor 4). The
 * Worker sets it from the verified token. The web app never sets a role.
 */
export const ROLE_HINT_HEADER = 'x-council-role'

interface JsonReply {
  value: unknown
  headers: Headers
}

/** Reads one JSON file. A reply that is not 2xx, or not JSON, is an error. */
async function readJson(path: string, signal?: AbortSignal): Promise<unknown> {
  return (await readJsonReply(path, signal)).value
}

/** As readJson, and also gives the reply headers. */
async function readJsonReply(path: string, signal?: AbortSignal): Promise<JsonReply> {
  // No request method is set: the default is GET. No body is ever sent.
  const response = await fetch(dataUrl(path), {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw new SnapshotError(`${path}: the server answered ${response.status}`, response.status)
  try {
    return { value: (await response.json()) as unknown, headers: response.headers }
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

export type SnapshotEntry = SnapshotIndex['snapshots'][number]

/** The snapshots of the index, newest first, each checked. A bad entry is a SnapshotError. */
function snapshotEntries(index: unknown): SnapshotEntry[] {
  const snapshots = (index as { snapshots?: unknown } | null)?.snapshots
  if (!Array.isArray(snapshots) || snapshots.length === 0) throw new SnapshotError('index.json: no snapshot is published')
  return snapshots.map((entry: unknown): SnapshotEntry => {
    const e = (entry ?? {}) as Partial<Record<keyof SnapshotEntry, unknown>>
    assertSafeSnapshotId(e.snapshot_id)
    const { week_start: week, revision, published_at: published } = e
    if (typeof week !== 'string' || !isMonday(week)) throw new SnapshotError('index.json: a week does not start on a Monday')
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) throw new SnapshotError('index.json: a bad revision')
    if (typeof published !== 'string' || Number.isNaN(Date.parse(published))) throw new SnapshotError('index.json: a bad publish time')
    return { snapshot_id: e.snapshot_id, week_start: week, revision, published_at: published }
  })
}

/**
 * The published snapshots of the council, newest first (the snapshot picker
 * of S10). It reads index.json only. The path names no council.
 */
export async function loadSnapshotList(signal?: AbortSignal): Promise<SnapshotEntry[]> {
  return snapshotEntries(await readJson('index.json', signal))
}

/**
 * Loads a published snapshot: the council files only, never a staff-only
 * file. With no `snapshotId` it is the newest. A `snapshotId` must be one
 * that the index names, or it is a SnapshotError and no file is read.
 * `signal` cancels the requests, for example when the user moves to another
 * screen. A file that fails the checks of `assertSnapshot` rejects with a
 * SnapshotError.
 */
export async function loadShowcase(signal?: AbortSignal, snapshotId?: string): Promise<Showcase> {
  const index = await readJson('index.json', signal)
  let id: string
  if (snapshotId === undefined) id = newestSnapshotId(index)
  else {
    const named = snapshotEntries(index).find((entry) => entry.snapshot_id === snapshotId)
    if (!named) throw new SnapshotError('The index does not name this snapshot')
    id = named.snapshot_id
  }
  signal?.throwIfAborted()
  const contents = await Promise.all(COUNCIL_FILES.map((file) => readJson(`${id}/${file}`, signal)))
  const files = Object.fromEntries(COUNCIL_FILES.map((file, i) => [file, contents[i]])) as Record<CouncilFile, unknown>
  return assertSnapshot(id, files)
}

export type OperationsResult =
  | { status: 'staff'; snapshotId: string; operations: Operations }
  | { status: 'officer' }

/**
 * The staff check. The web app cannot read the token, and it never decides a
 * role itself: it asks the Worker for operations.json of the newest snapshot.
 * - 200 and a good file: the Worker found role staff. The file is returned.
 * - 404: the Worker refused (it answers 404 to every role but staff), or the
 *   file is not published. Both mean: no staff screen.
 * - Anything else (500, not JSON, a bad shape, no index): a SnapshotError.
 * Before it asks, it reads the role hint that the Worker puts on index.json
 * (header X-Council-Role, from the verified token). When the hint is there
 * and is not exactly "staff", the answer is "officer" and operations.json
 * is not fetched: an officer screen then gets no 404 answer, and the
 * browser logs no error (review 4 minor 4). With no hint (a
 * server without it) the app asks, as before. A "staff" hint is not trusted:
 * only a good operations.json from the Worker gives "staff".
 * The answer only shows or hides menu entries and pages. The Worker still
 * decides each request, so a changed value in the browser gives no data.
 */
export async function loadOperations(signal?: AbortSignal): Promise<OperationsResult> {
  const index = await readJsonReply('index.json', signal)
  const id = newestSnapshotId(index.value)
  signal?.throwIfAborted()
  const hint = index.headers.get(ROLE_HINT_HEADER)
  if (hint !== null && hint !== 'staff') return { status: 'officer' }
  let value: unknown
  try {
    value = await readJson(`${id}/operations.json`, signal)
  } catch (error) {
    if (error instanceof SnapshotError && error.status === 404) return { status: 'officer' }
    throw error
  }
  return { status: 'staff', snapshotId: id, operations: assertOperations(value) }
}
