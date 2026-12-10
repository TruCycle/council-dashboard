// POST /upload/<dataset>: a council CSV file goes to quarantine.
//
// Officers and staff may both upload. The file is stored under the council of
// the verified token only, never a council from the form, path, query, header
// or file. Synthetic files only until the owner opens Gate B.
import {
  UPLOAD_DATASETS,
  UPLOAD_MAX_BYTES,
  UPLOAD_TEMPLATES,
  isFormulaCell,
  type UploadDataset,
} from '@council/contracts'
import type { Tenant } from './claims'
import { CsvError, parseCsv } from './csv'
import { plain } from './headers'
import type { UploadStore } from './types'

/** The largest number of data rows (the header row is not counted). */
export const MAX_UPLOAD_ROWS = 5000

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

function isCsvType(value: string | null): boolean {
  if (!value) return false
  const [type, ...params] = value.split(';')
  if (type!.trim().toLowerCase() !== 'text/csv') return false
  for (const param of params) {
    const [name, raw = ''] = param.split('=')
    if (name!.trim().toLowerCase() !== 'charset') continue
    const charset = raw.trim().replace(/^"|"$/g, '').toLowerCase()
    if (charset !== 'utf-8' && charset !== 'utf8') return false
  }
  return true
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
  if (!isCsvType(request.headers.get('Content-Type'))) return plain(415)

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

  let rows: string[][]
  try {
    rows = parseCsv(text, MAX_UPLOAD_ROWS + 1)
  } catch (error) {
    if (error instanceof CsvError && error.message === 'too many rows') return plain(422)
    return plain(400)
  }

  const template = UPLOAD_TEMPLATES[dataset]
  const [header, ...data] = rows
  if (!header || header.length !== template.length || header.some((name, i) => name !== template[i])) return plain(422)
  if (data.length === 0) return plain(422)
  for (const row of data) {
    if (row.length !== template.length) return plain(422)
    if (row.some(isFormulaCell)) return plain(422)
  }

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
