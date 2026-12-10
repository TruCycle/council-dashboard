import { cell } from '@council/contracts'
import type { Cell } from '@council/contracts'
import { formatDateTime, formatWeek } from '../lib/format'
import type { Showcase } from '../data/source'
import {
  Badge,
  Card,
  CAPTION,
  DATA_ISSUE_ROUTE,
  DataTable,
  describeCell,
  LinkButton,
  LoadErrorCard,
  StateCell,
  type Column,
} from '../parts'
import { Screen } from './Screen'

interface StateRow {
  name: string
  cell: Cell
}

/** One row for each cell state of contract v1. */
const STATE_ROWS: StateRow[] = [
  { name: 'Value', cell: cell.value(97) },
  { name: 'Real zero', cell: cell.zero() },
  { name: 'Not captured', cell: cell.notCaptured() },
  { name: 'Suppressed', cell: cell.suppressed() },
  { name: 'Total with a hidden part', cell: cell.partialTotal(22) },
  { name: 'No figure', cell: cell.noFigure() },
]

const STATE_COLUMNS: Column<StateRow>[] = [
  { key: 'state', header: 'State', render: (r) => r.name },
  { key: 'looks', header: 'Looks like', render: (r) => <StateCell cell={r.cell} className="font-semibold" /> },
  { key: 'spoken', header: 'Screen reader text', render: (r) => describeCell(r.cell).spoken },
]

function weekBefore(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
}

function Body({ data, retry }: { data: Showcase; retry: () => void }) {
  const { manifest } = data
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Card
          eyebrow={<Badge tone="neutral">No published snapshot</Badge>}
          title="This week's snapshot is not published yet"
          caption={`The weekly checks did not pass. You see the last good snapshot: week ${formatWeek(
            weekBefore(manifest.week_start),
            false,
          )}. Next attempt: ${formatDateTime(manifest.next_snapshot_at)}.`}
        >
          <LinkButton to={DATA_ISSUE_ROUTE} variant="secondary" className="mt-3">
            Report a data issue
          </LinkButton>
        </Card>
        <Card title="Cell states in a table">
          <DataTable
            caption="Cell states in a table"
            columns={STATE_COLUMNS}
            rows={STATE_ROWS}
            rowKey={(r) => r.name}
            className="mt-2.5"
          />
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <LoadErrorCard onRetry={retry} reference={manifest.snapshot_id} announce={false} />
        <Card tone="empty" title="No uploads yet" className="py-8">
          <p className="mb-3 mt-1.5">Upload your council&apos;s own totals to see them next to TruCycle counts.</p>
          <LinkButton to="/council-data" variant="primary">
            Open council data
          </LinkButton>
        </Card>
        <Card
          eyebrow={<Badge tone="warning">Session ended</Badge>}
          title="Sign in again"
          caption="You were signed out after 30 minutes with no activity. No data stays in this browser."
        />
        <Card title="Loading" action={<span className={CAPTION}>Skeleton, not a spinner</span>}>
          <div aria-hidden="true" className="mt-2.5 flex flex-col gap-2">
            <span className="tc-shimmer-block h-3.5 w-[70%] rounded-tc-sm" />
            <span className="tc-shimmer-block h-9 w-2/5 rounded-tc-sm" />
            <span className="tc-shimmer-block h-3.5 w-[55%] rounded-tc-sm" />
          </div>
        </Card>
      </div>
    </div>
  )
}

/** S18 States: how every screen shows missing, hidden and late data. */
export function S18States() {
  return (
    <Screen title="States" lead="How every screen shows missing, hidden and late data." scope={false}>
      {(data, retry) => <Body data={data} retry={retry} />}
    </Screen>
  )
}
