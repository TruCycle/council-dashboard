import { UPLOAD_DATASET_LABELS, UPLOAD_DATASETS, UPLOAD_MAX_ROWS, UPLOAD_TEMPLATES, cell } from '@council/contracts'
import type { Cell, CouncilFigure, UploadRecord } from '@council/contracts'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { UPLOADS_ENABLED } from '../flags'
import { formatDateTime } from '../lib/format'
import { Badge, CAPTION, Card, DataTable, LoadErrorCard, SourceBadge, StateCell, TEXT_LINK, type BadgeTone, type Column } from '../parts'
import { UploadForm } from '../parts/UploadForm'
import { ZoneFilter } from '../parts/ZoneFilter'
import { Screen } from './Screen'

/** The label of the council column. Exact wording of the PRD. */
export const COUNCIL_COLUMN = 'Council-supplied, not verified by TruCycle'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A calendar date ("2026-11-01") as "1 Nov 2026". */
function formatDate(date: string): string {
  const [y, m, d] = date.split('-')
  const month = Number(m) - 1
  return `${Number(d)} ${MONTHS[month] ?? ''} ${y}`
}

export function roleLabel(role: string): string {
  if (role === 'officer') return 'Officer'
  if (role === 'staff') return 'TruCycle staff'
  return role
}

const STATUS: Record<UploadRecord['status'], [string, BadgeTone]> = {
  in_quarantine: ['In quarantine', 'warning'],
  accepted: ['Accepted', 'soft'],
  rejected: ['Rejected', 'danger'],
  replaced: ['Replaced', 'neutral'],
}

function StatusBadge({ status }: { status: UploadRecord['status'] }) {
  const [label, tone] = STATUS[status]
  return <Badge tone={tone}>{label}</Badge>
}

const HISTORY_COLUMNS: Column<UploadRecord>[] = [
  { key: 'dataset', header: 'Dataset', render: (u) => UPLOAD_DATASET_LABELS[u.dataset] },
  { key: 'period', header: 'Period', render: (u) => `${formatDate(u.period_start)} to ${formatDate(u.period_end)}` },
  { key: 'role', header: 'Uploaded by', render: (u) => roleLabel(u.uploaded_by_role) },
  { key: 'at', header: 'Uploaded at', render: (u) => formatDateTime(u.uploaded_at) },
  { key: 'source', header: 'Source system', render: (u) => u.source_system },
  { key: 'reported', header: 'Reported to', render: (u) => u.reported_to },
  { key: 'version', header: 'Version', numeric: true, render: (u) => String(u.version) },
  { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
  { key: 'rows', header: 'Rows', numeric: true, render: (u) => u.row_count.toLocaleString('en-GB') },
]

interface Comparison {
  label: string
  trucycle: Cell
  council: CouncilFigure | null
  upload: UploadRecord | undefined
}

/** One council figure and where it comes from. It is shown, never added to anything. */
function CouncilCell({ figure, upload }: { figure: CouncilFigure | null; upload: UploadRecord | undefined }) {
  if (!figure) return <StateCell cell={cell.noFigure()} />
  return (
    <div className="flex flex-col items-start gap-1 text-left">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-semibold tabular-nums">
          {figure.value.toLocaleString('en-GB')} {figure.unit}
        </span>
        <SourceBadge source="council_upload" />
      </span>
      {upload ? (
        <span className={`${CAPTION} font-normal`}>
          Uploaded by {roleLabel(upload.uploaded_by_role)} on {formatDateTime(upload.uploaded_at)} · Source: {upload.source_system} ·
          Also reported to: {upload.reported_to} · Version {figure.version} · <StatusBadge status={upload.status} />
        </span>
      ) : null}
    </div>
  )
}

const SIDE_COLUMNS: Column<Comparison>[] = [
  { key: 'label', header: 'Measure', render: (r) => r.label },
  { key: 'trucycle', header: 'TruCycle', numeric: true, render: (r) => <StateCell cell={r.trucycle} /> },
  { key: 'council', header: COUNCIL_COLUMN, render: (r) => <CouncilCell figure={r.council} upload={r.upload} /> },
]

const RULES = [
  'Use the template of the dataset. The header row must be the same as the template, in the same order.',
  `Save the file as CSV UTF-8. The largest file is 1 MB and ${UPLOAD_MAX_ROWS.toLocaleString('en-GB')} data rows.`,
  'Write dates as YYYY-MM-DD. The period_start date is on or before the period_end date.',
  'Counts are whole numbers of 0 or more. Tonnes are numbers of 0 or more, for example 12.5.',
  'A cell must not start with =, +, - or @. A spreadsheet can run such a cell as a formula.',
  'Totals only. No names, no addresses and no other personal data.',
  'A new file goes to quarantine. TruCycle checks it before any figure is shown.',
  'Council figures are shown next to TruCycle figures. They are never added to TruCycle counts.',
]

function Body({ data }: { data: Showcase }) {
  const { uploads, comparisons } = data.councilData
  const rows: Comparison[] = comparisons.map((c) => ({
    ...c,
    upload: c.council ? uploads.find((u) => u.upload_id === c.council?.upload_id && u.version === c.council.version) : undefined,
  }))
  const base = import.meta.env.BASE_URL

  return (
    <>
      <ZoneFilter data={data} />
      <Card
        title="Side by side"
        caption="TruCycle figures and the figures that your council uploaded. Two sources in two columns. They are not added together."
      >
        <DataTable
          caption="Side by side: TruCycle and council figures"
          columns={SIDE_COLUMNS}
          rows={rows}
          rowKey={(r) => r.label}
          className="mt-3"
        />
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Upload rules">
          {UPLOADS_ENABLED ? null : (
            <p role="note" className="mt-3 rounded-tc-md bg-tc-brand-soft px-4 py-3 text-sm font-semibold text-tc-brand-ink">
              Uploads are not open in the pilot yet. The rules and the templates are here so that you can prepare your files.
            </p>
          )}
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-tc-brand-body">
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Card>
        <Card title="Templates" caption="Each template is a CSV file with the header row only.">
          <ul className="mt-3 space-y-3">
            {UPLOAD_DATASETS.map((dataset) => (
              <li key={dataset}>
                <a href={`${base}templates/${dataset}.csv`} download className={`${TEXT_LINK} -my-3 inline-flex min-h-11 items-center`}>
                  {UPLOAD_DATASET_LABELS[dataset]} template (CSV)
                </a>
                <p className={`${CAPTION} break-all font-mono`}>{UPLOAD_TEMPLATES[dataset].join(',')}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {UPLOADS_ENABLED ? <UploadForm /> : null}

      <Card title="Upload history" caption="Each file that your council uploaded, newest first.">
        {uploads.length === 0 ? (
          <p className={`${CAPTION} mt-3`}>No file has been uploaded yet.</p>
        ) : (
          <DataTable caption="Upload history" columns={HISTORY_COLUMNS} rows={uploads} rowKey={(u) => `${u.upload_id}-${u.version}`} className="mt-3" />
        )}
      </Card>
    </>
  )
}

/** S9 Council data: the council's own uploads, with provenance, beside TruCycle figures. */
export function S09CouncilData() {
  return (
    <Screen title="Council data" lead="Figures that your council uploaded, where they come from, and TruCycle figures beside them.">
      {(data, retry) =>
        // The TruCycle cells of the comparisons go through the screen guard (review 4 minor 2).
        screenIsUnsafe(data, 'S9') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
