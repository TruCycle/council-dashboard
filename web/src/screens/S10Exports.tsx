import type { Exports } from '@council/contracts'
import { useState } from 'react'
import type { Showcase } from '../data/source'
import { formatDateTime } from '../lib/format'
import { snapshotCsv, snapshotFileName } from '../lib/snapshotCsv'
import { Button, CAPTION, Card, DataTable, type Column } from '../parts'
import { roleLabel } from './S09CouncilData'
import { Screen } from './Screen'

type ExportEntry = Exports['history'][number]

const HISTORY_COLUMNS: Column<ExportEntry>[] = [
  { key: 'at', header: 'Exported at', render: (e) => formatDateTime(e.exported_at) },
  { key: 'snapshot', header: 'Snapshot', render: (e) => e.snapshot_id },
  { key: 'file', header: 'File', render: (e) => <span className="break-all">{e.file}</span> },
  { key: 'by', header: 'By', render: (e) => roleLabel(e.by_role) },
]

/**
 * Saves text as a file. The file is made in the browser (a Blob): no request
 * is sent and nothing is recorded on the server.
 */
function saveText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const CONTENT = ['Counts this week', 'Counts the week before', 'Outcomes by item type', 'Zones'] as const

function Body({ data }: { data: Showcase }) {
  const [saved, setSaved] = useState<string | null>(null)
  const [snapshotId, setSnapshotId] = useState(data.manifest.snapshot_id)
  const [sections, setSections] = useState<string[]>([...CONTENT])
  const name = snapshotFileName(data)
  const { history } = data.exports
  const toggle = (section: string) => {
    setSections((cur) => (cur.includes(section) ? cur.filter((s) => s !== section) : [...cur, section]))
  }

  return (
    <>
      <Card
        title="Export this snapshot"
        caption={`Snapshot ${data.manifest.snapshot_id}. CSV only. The file is the published figures you choose below.`}
      >
        <div className="mt-3 flex flex-col gap-3">
          <div role="group" aria-label="Snapshot" className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={snapshotId === data.manifest.snapshot_id}
              onClick={() => setSnapshotId(data.manifest.snapshot_id)}
              className="inline-flex min-h-11 items-center rounded-full border border-tc-brand-deep bg-tc-brand-deep px-3.5 text-sm font-medium text-tc-brand-surface"
            >
              {data.manifest.snapshot_id}
            </button>
          </div>
          <p className={CAPTION}>This page has the snapshot loaded now. CSV is the only format in this release.</p>
          <div role="group" aria-label="Content" className="flex flex-wrap gap-2">
            {CONTENT.map((section) => {
              const on = sections.includes(section)
              return (
                <button
                  key={section}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(section)}
                  className={on ? 'inline-flex min-h-11 items-center rounded-full border border-tc-brand-deep bg-tc-brand-deep px-3.5 text-sm font-medium text-tc-brand-surface' : 'inline-flex min-h-11 items-center rounded-full border border-tc-brand-control bg-tc-brand-surface px-3.5 text-sm font-medium text-tc-brand-deep'}
                >
                  {section}
                </button>
              )
            })}
          </div>
        </div>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-tc-brand-body">
          <li>Your browser makes the file from the data on this page. Nothing is sent.</li>
          <li>Published figures only. A suppressed figure shows the word “Suppressed”, never a number.</li>
          <li>A figure that a screen hides shows “Hidden on this view”.</li>
          <li>Council-supplied figures are not in this file. They are on the Council data screen.</li>
        </ul>
        <Button
          variant="primary"
          className="mt-4"
          onClick={() => {
            saveText(snapshotCsv(data, undefined, sections), name)
            setSaved(name)
          }}
        >
          Download CSV
        </Button>
        <p role="status" className={`${CAPTION} mt-2`}>
          {saved ? `Downloaded ${saved}` : ''}
        </p>
      </Card>

      <Card title="Export history" caption="Exports that the service recorded, newest first. A download from this page is made in your browser and is not on this list.">
        {history.length === 0 ? (
          <p className={`${CAPTION} mt-3`}>No export is recorded yet.</p>
        ) : (
          <DataTable caption="Export history" columns={HISTORY_COLUMNS} rows={history} rowKey={(e) => `${e.exported_at}-${e.file}`} className="mt-3" />
        )}
      </Card>
    </>
  )
}

/** S10 Exports. */
export function S10Exports() {
  return (
    <Screen title="Exports" lead="Download the published figures of this snapshot as a CSV file.">
      {(data) => <Body data={data} />}
    </Screen>
  )
}
