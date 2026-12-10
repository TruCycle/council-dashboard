import type { Operations } from '@council/contracts'
import type { Showcase } from '../data/source'
import { formatCount, formatDateTime, formatWeek } from '../lib/format'
import { Badge, Card, DataTable, type Column } from '../parts'
import { StaffScreen } from './StaffScreen'

interface Fact {
  name: string
  value: string
}

const FACT_COLUMNS: Column<Fact>[] = [
  { key: 'name', header: 'Fact', render: (r) => r.name },
  { key: 'value', header: 'Value', render: (r) => r.value },
]

type Isolation = Operations['isolation_tests'][number]

const ISOLATION_COLUMNS: Column<Isolation>[] = [
  { key: 'id', header: 'Test', render: (r) => r.id },
  {
    key: 'result',
    header: 'Result',
    render: (r) => (r.passed ? <Badge tone="soft">Passed</Badge> : <Badge tone="danger">Failed</Badge>),
  },
]

function Body({ data, operations }: { data: Showcase; operations: Operations }) {
  const { manifest } = data
  const run = operations.builder_run
  const facts: Fact[] = [
    { name: 'Snapshot', value: manifest.snapshot_id },
    { name: 'Revision', value: `${manifest.revision}${manifest.revision_note ? `: ${manifest.revision_note}` : ''}` },
    { name: 'Listing week', value: formatWeek(manifest.week_start) },
    { name: 'Cut-off', value: formatDateTime(manifest.cutoff_at) },
    { name: 'Builder started', value: formatDateTime(run.started_at) },
    { name: 'Builder finished', value: formatDateTime(run.finished_at) },
    { name: 'Published', value: formatDateTime(manifest.published_at) },
    { name: 'Next snapshot', value: formatDateTime(manifest.next_snapshot_at) },
    { name: 'Contract version', value: manifest.contract_version },
    { name: 'Method version', value: manifest.method_version },
  ]
  const events: Fact[] = [
    { name: 'Events read', value: formatCount(run.events_read) },
    { name: 'Events rejected', value: formatCount(run.events_rejected) },
  ]

  return (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Snapshot run" caption="Times are UK time. Every time is from the files of this snapshot.">
          <DataTable caption="Snapshot run" columns={FACT_COLUMNS} rows={facts} rowKey={(r) => r.name} className="mt-3" />
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="Events of this council"
            caption="The builder reads the events of this council only. It filters them by council first."
          >
            <DataTable caption="Events of this council" columns={FACT_COLUMNS} rows={events} rowKey={(r) => r.name} className="mt-3" />
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-semibold">Sum rule</span>
              {run.sum_rule_passed ? <Badge tone="soft">Passed</Badge> : <Badge tone="danger">Failed</Badge>}
              <span className="text-tc-brand-body">C3 + C4 + C5 + C6 + C8 = C1 on the raw counts.</span>
            </p>
          </Card>
          <Card title="Isolation tests" caption="Tests ISO-01 to ISO-06 of the Worker, as this snapshot file records them.">
            {operations.isolation_tests.length === 0 ? (
              <p className="mt-3 rounded-tc-md bg-tc-brand-soft px-4 py-3 text-tc-brand-body">
                No isolation results in this snapshot file. The builder does not run these tests.
              </p>
            ) : (
              <DataTable
                caption="Isolation tests"
                columns={ISOLATION_COLUMNS}
                rows={operations.isolation_tests}
                rowKey={(r) => r.id}
                className="mt-3"
              />
            )}
          </Card>
          <Card title="Cells hidden by the cross-file loop">
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-tc-md bg-tc-brand-soft p-4">
              <Badge tone="notCaptured">Not in the snapshot file</Badge>
              <span className="text-tc-brand-body">operations.json of contract 1.2 has no field for this list.</span>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}

/** S12 Operations. For TruCycle staff only: the Worker serves its file to role staff. */
export function S12Operations() {
  return (
    <StaffScreen title="Operations" lead="How this week's snapshot of this council was built and checked.">
      {(data, operations) => <Body data={data} operations={operations} />}
    </StaffScreen>
  )
}
