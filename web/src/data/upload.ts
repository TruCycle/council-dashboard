// The one write of the web app: a council CSV file goes to quarantine.
//
// The narrow exception to rule R-23 (scripts/check-r23.mjs). It is used only
// when UPLOADS_ENABLED is true (web/src/flags.ts). Owner decision D-38 is open.
// - One POST, to the same-origin path `/upload/<dataset>`, where the dataset
//   is one of UPLOAD_DATASETS. The Worker takes the council from the verified
//   token, never from this request.
// - The body is the CSV file, as `text/csv`. The page checks the file with
//   validateUpload of the contract before it calls this function.
// - No other method, path or header. The file is not shown to anyone until
//   TruCycle checks it.
import { UPLOAD_DATASETS, type UploadDataset } from '@council/contracts'

export interface UploadReceipt {
  upload_id: string
  status: 'in_quarantine'
}

/** The server did not take the file. `status` is the HTTP status. */
export class UploadError extends Error {
  override name = 'UploadError'
  constructor(readonly status: number) {
    super(`The upload was not taken (status ${status})`)
  }
}

function isUploadDataset(value: unknown): value is UploadDataset {
  return (UPLOAD_DATASETS as readonly unknown[]).includes(value)
}

function isReceipt(value: unknown): value is UploadReceipt {
  const r = value as Partial<UploadReceipt> | null
  return typeof r === 'object' && r !== null && typeof r.upload_id === 'string' && r.status === 'in_quarantine'
}

/** Sends one checked CSV file. Resolves with the quarantine receipt (HTTP 202). */
export async function sendUpload(dataset: UploadDataset, csv: ArrayBuffer, signal?: AbortSignal): Promise<UploadReceipt> {
  if (!isUploadDataset(dataset)) throw new RangeError('Unknown upload dataset')
  const response = await fetch(`/upload/${dataset}`, { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv, credentials: 'same-origin', signal })
  if (response.status !== 202) throw new UploadError(response.status)
  let reply: unknown
  try {
    reply = await response.json()
  } catch {
    throw new UploadError(response.status)
  }
  if (!isReceipt(reply)) throw new UploadError(response.status)
  return { upload_id: reply.upload_id, status: reply.status }
}
