// Path rules. The path never names a council: the council comes from the token.
import { SNAPSHOT_FILES, UPLOAD_DATASETS, snapshotIndexPath, snapshotPath, type SnapshotFile } from '@council/contracts'
import { isSafeId } from './config'

export const BOUNDARY_FILE = 'boundary.geojson'
export type DataFile = SnapshotFile | typeof BOUNDARY_FILE

export type DataTarget = { kind: 'index' } | { kind: 'file'; snapshotId: string; file: DataFile }

const DATA_PREFIX = '/data/'
const MAX_PATH_LENGTH = 512

/** True for `/data` and every path under it, in any letter case. Never ASSETS. */
export function isDataFamily(pathname: string): boolean {
  return /^\/data(\/|$)/i.test(pathname)
}

/** True for `/upload` and every path under it, in any letter case. */
export function isUploadFamily(pathname: string): boolean {
  return /^\/upload(\/|$)/i.test(pathname)
}

/**
 * Parses `/data/<rest>`. `<rest>` is exactly `index.json` or
 * `<snapshot id>/<file>`. Anything else is null (404, same body as a missing
 * file): dot segments, encoded characters, backslash, double slash, NUL,
 * extra segments, unknown files.
 */
export function parseDataPath(pathname: string): DataTarget | null {
  if (pathname.length > MAX_PATH_LENGTH || !pathname.startsWith(DATA_PREFIX)) return null
  const raw = pathname.slice(DATA_PREFIX.length)
  // Decode once. A valid path has no encoded character, so any change is refused.
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    return null
  }
  if (decoded !== raw || decoded.includes('%')) return null
  if (/[\\\0]|\/\/|\.\./.test(decoded)) return null
  if (!/^[a-z0-9./-]+$/.test(decoded)) return null
  const segments = decoded.split('/')
  if (segments.length === 1 && segments[0] === 'index.json') return { kind: 'index' }
  if (segments.length !== 2) return null
  const [snapshotId, file] = segments as [string, string]
  if (!isSafeId(snapshotId)) return null
  if (file !== BOUNDARY_FILE && !(SNAPSHOT_FILES as readonly string[]).includes(file)) return null
  return { kind: 'file', snapshotId, file: file as DataFile }
}

/**
 * The storage key of a data target under the token council. Uses the contract
 * path helpers, which check the ids again.
 *
 * Contract gap: `snapshotPath` does not accept `boundary.geojson`. The boundary
 * is read from the same snapshot folder (`snapshots/<council>/<snapshot>/`),
 * the place where `scripts/write-snapshots.ts` writes it.
 */
export function dataKey(council: string, target: DataTarget): string {
  if (target.kind === 'index') return snapshotIndexPath(council)
  if (target.file === BOUNDARY_FILE) {
    const manifestKey = snapshotPath(council, target.snapshotId, 'manifest.json')
    return manifestKey.slice(0, -'manifest.json'.length) + BOUNDARY_FILE
  }
  return snapshotPath(council, target.snapshotId, target.file)
}

/**
 * The header-only CSV templates of the S9 screen (`web/public/templates/`).
 * These exact paths are the only CSV files that ASSETS may serve.
 */
const TEMPLATE_PATHS: ReadonlySet<string> = new Set(UPLOAD_DATASETS.map((dataset) => `/templates/${dataset}.csv`))

/** True for exactly `/templates/<upload dataset>.csv`. */
export function isTemplatePath(pathname: string): boolean {
  return TEMPLATE_PATHS.has(pathname)
}

/**
 * True when a path may be sent to ASSETS: the app shell, its static files and
 * client routes, and the CSV templates (exact allow-list). Never `/data`,
 * never a JSON or GeoJSON file (the build puts a local preview of the data in
 * `web/dist/data/`), never another CSV file, a hidden file, a source map, an
 * encoded character or an odd segment.
 */
export function isServableAppPath(pathname: string): boolean {
  if (isTemplatePath(pathname)) return true
  if (pathname.length > MAX_PATH_LENGTH || isDataFamily(pathname)) return false
  if (!/^\/[A-Za-z0-9._~/-]*$/.test(pathname)) return false
  if (pathname.includes('//')) return false
  for (const segment of pathname.slice(1).split('/')) {
    if (segment.startsWith('.') || segment.endsWith('.')) return false
  }
  // Trailing slashes do not hide a refused extension (review 5 m-B).
  return !/\.(json|geojson|map|csv)\/*$/i.test(pathname)
}

/**
 * The path of a request URL exactly as it was sent, before the URL parser
 * resolves dot segments (`/x/../`, `%2e`) or turns `\` into `/`. Null when the
 * text is not an absolute URL.
 */
export function rawPathname(requestUrl: string): string | null {
  const match = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#\\]*([^?#]*)/.exec(requestUrl)
  if (!match) return null
  return match[1] === '' ? '/' : match[1]!
}
