// The upload control of S9. It is rendered only when UPLOADS_ENABLED is true
// (web/src/flags.ts). Owner decision D-38 is open, so the flag is off.
//
// Rule R-23 has one narrow exception for this file: it may hold one file
// input (`<input type="file" ... />` on one line), and no other field. The
// file is checked in the browser with validateUpload of the contract, the
// same rules as the Worker, before data/upload.ts sends it.
import { UPLOAD_DATASET_LABELS, UPLOAD_DATASETS, validateUpload, type UploadDataset, type UploadRowError } from '@council/contracts'
import { useId, useState } from 'react'
import { sendUpload, UploadError, type UploadReceipt } from '../data/upload'
import { classNames } from '../lib/classNames'
import { Badge } from './Badge'
import { Button } from './Button'
import { CAPTION, Card } from './Card'

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'refused'; errors: UploadRowError[] }
  | { kind: 'failed'; status: number | null }
  | { kind: 'sent'; receipt: UploadReceipt }

const CHIP = 'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors'
const FILE_INPUT =
  'block w-full text-sm text-tc-brand-ink file:mr-3 file:min-h-11 file:rounded-tc-md file:border file:border-tc-brand-control file:bg-tc-brand-surface file:px-4 file:py-2 file:text-sm file:font-semibold file:text-tc-brand-deep hover:file:bg-tc-brand-soft'

/** Reads a chosen file as bytes. FileReader works in every supported browser. */
function readBytes(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => (reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('not read')))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

export function UploadForm() {
  const inputId = useId()
  const [dataset, setDataset] = useState<UploadDataset>(UPLOAD_DATASETS[0])
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })

  function choose(files: FileList | null) {
    setFile(files?.[0] ?? null)
    setPhase({ kind: 'idle' })
  }

  async function checkAndSend() {
    if (!file) return
    setPhase({ kind: 'busy' })
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setPhase({ kind: 'refused', errors: [{ row: 0, message: 'Choose a .csv file. Save the sheet as "CSV UTF-8".' }] })
      return
    }
    try {
      const csv = await readBytes(file)
      const check = validateUpload({ dataset, contentType: 'text/csv', bytes: new Uint8Array(csv) })
      if (!check.ok) {
        setPhase({ kind: 'refused', errors: check.errors })
        return
      }
      setPhase({ kind: 'sent', receipt: await sendUpload(dataset, csv) })
    } catch (error) {
      setPhase({ kind: 'failed', status: error instanceof UploadError ? error.status : null })
    }
  }

  return (
    <Card title="Send a file" caption="The file is checked here first. Then it goes to quarantine until TruCycle checks it.">
      <div role="group" aria-label="Dataset" className="mt-4 flex flex-wrap gap-2">
        {UPLOAD_DATASETS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === dataset}
            onClick={() => {
              setDataset(d)
              setPhase({ kind: 'idle' })
            }}
            className={classNames(
              CHIP,
              d === dataset
                ? 'border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface'
                : 'border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft',
            )}
          >
            {UPLOAD_DATASET_LABELS[d]}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold text-tc-brand-ink">
          CSV file
        </label>
        <input type="file" id={inputId} accept=".csv,text/csv" onChange={(e) => choose(e.currentTarget.files)} className={FILE_INPUT} />
        <p className={CAPTION}>Use the template of the dataset. Totals only: no names and no addresses.</p>
      </div>
      <Button variant="primary" className="mt-4" disabled={!file || phase.kind === 'busy'} onClick={() => void checkAndSend()}>
        Check and send
      </Button>

      {phase.kind === 'refused' ? (
        <div role="alert" className="mt-4 rounded-tc-md bg-tc-brand-dangerSoft px-4 py-3 text-sm text-tc-brand-ink">
          <p className="font-semibold text-tc-brand-danger">The file was not sent. Correct these rows, then choose the file again.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {phase.errors.map((e, i) => (
              <li key={`${e.row}-${i}`}>{e.message}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {phase.kind === 'failed' ? (
        <p role="alert" className="mt-4 rounded-tc-md bg-tc-brand-dangerSoft px-4 py-3 text-sm text-tc-brand-ink">
          {phase.status === null
            ? 'The file was not sent. Check your connection and try again.'
            : `The server did not take the file (status ${phase.status}). Nothing was published.`}
        </p>
      ) : null}
      <div role="status" className="mt-4">
        {phase.kind === 'sent' ? (
          <div className="flex flex-wrap items-center gap-2 text-sm text-tc-brand-ink">
            <Badge tone="warning">In quarantine</Badge>
            <span>
              Received. The file is in quarantine. TruCycle checks it before any figure is shown. Reference: {phase.receipt.upload_id}
            </span>
          </div>
        ) : null}
      </div>
    </Card>
  )
}
