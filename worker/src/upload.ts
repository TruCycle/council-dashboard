// POST /upload/<dataset>: a council CSV file goes to quarantine.
//
// The route is OFF unless the server flag UPLOADS_ENABLED is exactly "true"
// (owner decision D-38). When it is off, the router treats an /upload path
// like any unknown path outside /data/ (review 5 m-A), and this file is not used.
//
// Officers and staff may both upload. The file is stored under the council of
// the verified token only, never a council from the form, path, query, header
// or file. Synthetic files only until the owner opens Gate B.
//
// The Worker makes the HTTP checks (route, dataset, same origin, Access
// identity, content type, length, size, daily limit, UTF-8, CSV syntax). The
// file rules (header row, cells, formula cells, control and direction
// characters, dates, counts, tonnes, empty text cells, zone codes,
// UPLOAD_MAX_ROWS) are those of validateUpload in the contract: the browser
// applies the same function. The Worker also gives it the ward codes of the
// token council, read from the published boundary (wards.ts).
import {
  UPLOAD_DATASETS,
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_ROWS,
  UPLOAD_TEMPLATES,
  isCsvContentType,
  validateUpload,
  type UploadDataset,
} from '@council/contracts'
import { readLimited } from './bytes'
import type { Tenant } from './claims'
import { CsvError, parseCsv } from './csv'
import { plain } from './headers'
import type { JwtPayload } from './jwt'
import type { SnapshotStore, UploadStore } from './types'
import { readWardCodes } from './wards'

/**
 * The most files that one council may send in one UTC day (officers and staff
 * together). A refused file does not count. The count is the number of files
 * in `uploads/<council>/quarantine/<day>/`. Two requests at the same moment
 * can both pass the count (R2 has no atomic counter), so the true limit is
 * this number plus the number of parallel requests: enough for a pilot.
 */
export const UPLOADS_PER_COUNCIL_PER_DAY = 20

export interface UploadDeps {
  uploads: UploadStore
  snapshots: SnapshotStore
  newId: () => string
  now: () => number
}

/** The dataset of `/upload/<dataset>`, or null. */
export function uploadDataset(pathname: string): UploadDataset | null {
  const match = /^\/upload\/([a-z_]+)$/.exec(pathname)
  const name = match?.[1]
  return name && (UPLOAD_DATASETS as readonly string[]).includes(name) ? (name as UploadDataset) : null
}

/**
 * Same origin only, from a browser. BOTH are needed:
 * - `Sec-Fetch-Site: same-origin`. The browser sets it, and a page script
 *   cannot set or change it (a forbidden header name). It tells a request of
 *   this site's own page from a request that another site's page started.
 * - `Origin` equal to the request origin. Every browser sends it on a POST.
 * A request with only one of them is refused: an Origin alone is the old
 * rule that review 4 (SF-1) found too weak. A browser without Sec-Fetch-Site
 * (very old) cannot upload; this fails closed. A client outside a browser can
 * write both headers, so these checks are not the identity check: the
 * verified Access token with a person's identity is (hasPersonIdentity).
 */
export function isSameOrigin(request: Request, url: URL): boolean {
  return request.headers.get('Sec-Fetch-Site') === 'same-origin' && request.headers.get('Origin') === url.origin
}

/**
 * True when the verified Access token names a person: a non-empty `sub`, and
 * no `common_name`. Access gives a service token an empty `sub` and a
 * `common_name` (its client id). A service token may read, but not upload.
 */
export function hasPersonIdentity(payload: JwtPayload): boolean {
  const sub = Object.hasOwn(payload, 'sub') ? payload.sub : undefined
  if (typeof sub !== 'string' || sub.trim() === '') return false
  return !Object.hasOwn(payload, 'common_name')
}

/** The UTC day (YYYY-MM-DD) of a time in milliseconds. */
function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export async function handleUpload(
  request: Request,
  url: URL,
  tenant: Tenant,
  payload: JwtPayload,
  deps: UploadDeps,
): Promise<Response> {
  const dataset = uploadDataset(url.pathname)
  if (!dataset) return plain(404)
  if (!isSameOrigin(request, url)) return plain(403)
  if (!hasPersonIdentity(payload)) return plain(403)
  const contentType = request.headers.get('Content-Type')
  if (!isCsvContentType(contentType)) return plain(415)

  const lengthHeader = request.headers.get('Content-Length')
  if (lengthHeader === null) return plain(411)
  if (!/^\d{1,10}$/.test(lengthHeader.trim())) return plain(400)
  const declared = Number(lengthHeader.trim())
  if (declared > UPLOAD_MAX_BYTES) return plain(413)

  // The daily limit, before the body is read. The list is not followed past
  // its first page: a truncated list means the limit may be reached, so the
  // upload is refused (fail closed).
  const dayFolder = `uploads/${tenant.council}/quarantine/${utcDay(deps.now())}/`
  const sent = await deps.uploads.list({ prefix: dayFolder, limit: UPLOADS_PER_COUNCIL_PER_DAY })
  if (sent.truncated || sent.objects.length >= UPLOADS_PER_COUNCIL_PER_DAY) return plain(429)

  // Count the bytes while reading: the stated length may be false.
  const bytes = await readLimited(request.body, UPLOAD_MAX_BYTES)
  if (!bytes) return plain(413)
  if (bytes.byteLength !== declared) return plain(400)

  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return plain(400)
  }

  // A broken CSV body is a bad request. The row limit is a file rule (422).
  try {
    parseCsv(text, UPLOAD_MAX_ROWS + 1)
  } catch (error) {
    if (!(error instanceof CsvError && error.message === 'too many rows')) return plain(400)
  }

  // The zone codes must be wards of the token council. If the ward list
  // cannot be read, nothing is stored (503, never allow).
  let knownZoneCodes: string[] | undefined
  if (UPLOAD_TEMPLATES[dataset].includes('zone_code')) {
    const wards = await readWardCodes(deps.snapshots, tenant.council)
    if (!wards) return plain(503)
    knownZoneCodes = wards
  }

  const check = validateUpload({ dataset, contentType, bytes, knownZoneCodes })
  // The body stays short (ISO-05). The browser shows the row errors: it runs
  // the same validateUpload before it sends the file.
  if (!check.ok) return plain(422)

  const uploadId = deps.newId()
  const key = `${dayFolder}${uploadId}.csv`
  await deps.uploads.put(key, bytes, {
    httpMetadata: { contentType: 'text/csv; charset=utf-8' },
    customMetadata: {
      dataset,
      uploaded_at: new Date(deps.now()).toISOString(),
      role: tenant.role,
      byte_length: String(bytes.byteLength),
    },
  })
  return new Response(JSON.stringify({ upload_id: uploadId, status: 'in_quarantine' }), {
    status: 202,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
