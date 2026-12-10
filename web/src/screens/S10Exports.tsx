import type { Exports } from '@council/contracts'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Showcase } from '../data/source'
import { useShowcase, useSnapshotList } from '../data/useShowcase'
import { formatDateTime, formatWeek } from '../lib/format'
import { EXPORT_CONTENTS, exportContent, snapshotCsv, snapshotFileName, type ExportContent } from '../lib/snapshotCsv'
import { Button, CAPTION, Card, DataTable, LoadingState, type Column } from '../parts'
import { Picker, type PickerOption } from './Picker'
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

/** The name of a snapshot in the picker: its week and revision. */
function snapshotLabel(week: string, revision: number, newest: boolean): string {
  return `${formatWeek(week)}, revision ${revision}${newest ? ' (newest)' : ''}`
}

const CONTENT_TEXT: Record<ExportContent, string> = {
  all: 'counts this week, counts the week before, outcomes by item type, and zones',
  counts: 'counts this week and counts the week before',
  outcomes: 'outcomes by item type',
  zones: 'zones (listed and handed over, by ward)',
}

function Body({ data }: { data: Showcase }) {
  const [params] = useSearchParams()
  const [content, setContent] = useState<ExportContent>(() => exportContent(params.get('content')))
  const newestId = data.manifest.snapshot_id
  const [picked, setPicked] = useState(newestId)
  const [saved, setSaved] = useState<string | null>(null)
  const list = useSnapshotList()
  // A picked older snapshot is loaded with the same checks as the newest.
  const other = useShowcase(picked !== newestId, picked === newestId ? undefined : picked)
  const shown = picked === newestId ? data : other.state.status === 'ready' ? other.state.data : null
  const { history } = data.exports

  // Only the snapshots of the loaded index. Until it loads, the snapshot of this page.
  const snapshots: PickerOption[] =
    list.status === 'ready'
      ? list.snapshots.map((s, i) => ({ value: s.snapshot_id, label: snapshotLabel(s.week_start, s.revision, i === 0) }))
      : [{ value: newestId, label: snapshotLabel(data.manifest.week_start, data.manifest.revision, true) }]

  return (
    <>
      <Card
        title="Export this snapshot"
        caption={`Snapshot ${shown?.manifest.snapshot_id ?? picked}. A CSV file of the published figures: ${CONTENT_TEXT[content]}.`}
      >
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          <Picker
            label="Snapshot"
            options={snapshots}
            value={picked}
            onPick={(id) => {
              setPicked(id)
              setSaved(null)
            }}
          />
          <Picker
            label="Table"
            options={EXPORT_CONTENTS}
            value={content}
            onPick={(value) => {
              setContent(exportContent(value))
              setSaved(null)
            }}
          />
        </div>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-tc-brand-body">
          <li>Your browser makes the file from the published files of the snapshot. Nothing is sent.</li>
          <li>Published figures only. A suppressed figure shows the word “Suppressed”, never a number.</li>
          <li>A figure that a screen hides shows “Hidden on this view”.</li>
          <li>Council-supplied figures are not in this file. They are on the Council data screen.</li>
        </ul>
        {picked !== newestId && other.state.status === 'loading' ? <LoadingState label="Loading the snapshot" /> : null}
        {picked !== newestId && other.state.status === 'error' ? (
          <div role="alert" className="mt-3 font-semibold text-tc-brand-ink">
            The files of this snapshot did not load. Nothing is shown as zero.{' '}
            <Button variant="secondary" className="mt-2" onClick={other.retry}>
              Try again
            </Button>
          </div>
        ) : null}
        <Button
          variant="primary"
          className="mt-4"
          disabled={shown === null}
          onClick={() => {
            if (!shown) return
            const name = snapshotFileName(shown, content)
            saveText(snapshotCsv(shown, undefined, content), name)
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
    <Screen title="Exports" lead="Download the published figures of a snapshot as a CSV file.">
      {(data) => <Body data={data} />}
    </Screen>
  )
}
