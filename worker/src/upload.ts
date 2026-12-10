// POST /upload/<dataset>: a council CSV file goes to quarantine.
//
// Officers and staff may both upload. The file is stored under the council of
// the verified token only, never a council from the form, path, query, header
// or file. Synthetic files only until the owner opens Gate B.
//
// The Worker makes the HTTP checks (route, dataset, same origin, content type,
// length, size, UTF-8, CSV syntax). The file rules (header row, cells, formula
// cells, dates, counts, tonnes, empty text cells, UPLOAD_MAX_ROWS) are those of
// validateUpload in the contract: the browser applies the same function.
import {
  UPLOAD_DATASETS,
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_ROWS,
  isCsvContentType,
  validateUpload,
  type UploadDataset,
} from '@council/contracts'
import type { Tenant } from './claims'
import { CsvError, parseCsv } from './csv'
import { plain } from './headers'
import type { UploadStore } from './types'

export interface UploadDeps {
  uploads: UploadStore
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
 * Same origin only. `Sec-Fetch-Site` must be `same-origin` when present, and
 * `Origin` must equal the request origin when present. One of them is needed.
 */
export function isSameOrigin(request: Request, url: URL): boolean {
  const site = request.headers.get('Sec-Fetch-Site')
  const origin = request.headers.get('Origin')
  if (site !== null && site !== 'same-origin') return false
  if (origin !== null && origin !== url.origin) return false
  return site !== null || origin !== null
}

/** Reads at most `limit` bytes. Returns null when the body is longer. */
async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array | null> {
  if (!body) return new Uint8Array(0)
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

export async function handleUpload(request: Request, url: URL, tenant: Tenant, deps: UploadDeps): Promise<Response> {
  const dataset = uploadDataset(url.pathname)
  if (!dataset) return plain(404)
  if (!isSameOrigin(request, url)) return plain(403)
  const contentType = request.headers.get('Content-Type')
  if (!isCsvContentType(contentType)) return plain(415)

  const lengthHeader = request.headers.get('Content-Length')
  if (lengthHeader === null) return plain(411)
  if (!/^\d{1,10}$/.test(lengthHeader.trim())) return plain(400)
  const declared = Number(lengthHeader.trim())
  if (declared > UPLOAD_MAX_BYTES) return plain(413)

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

  const check = validateUpload({ dataset, contentType, bytes })
  // The body stays short (ISO-05). The browser shows the row errors: it runs
  // the same validateUpload before it sends the file.
  if (!check.ok) return plain(422)

  const uploadId = deps.newId()
  const key = `uploads/${tenant.council}/quarantine/${uploadId}.csv`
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
