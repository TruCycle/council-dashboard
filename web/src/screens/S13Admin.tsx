import { MIN_ACCOUNTS_FOR_BOARD, MIN_COUNCILS_FOR_POSITION, ROLES, SUPPRESSION_K } from '@council/contracts'
import type { Role, ZoneRow } from '@council/contracts'
import type { Showcase } from '../data/source'
import { Badge, Card, DataTable, type Column } from '../parts'
import { StaffScreen } from './StaffScreen'

interface Fact {
  name: string
  value: string
}

const FACT_COLUMNS: Column<Fact>[] = [
  { key: 'name', header: 'Setting', render: (r) => r.name },
  { key: 'value', header: 'Value', numeric: true, render: (r) => r.value },
]

const NOT_IN_DATA = <Badge tone="notCaptured">Not in the showcase data</Badge>

const ROLE_TEXT: Record<Role, { name: string; opens: string }> = {
  officer: { name: 'Council officer', opens: 'The council screens of one council' },
  staff: { name: 'TruCycle staff', opens: 'The council screens, Operations and Admin' },
}

const ROLE_COLUMNS: Column<Role>[] = [
  { key: 'role', header: 'Role', render: (r) => ROLE_TEXT[r].name },
  { key: 'opens', header: 'Can open', render: (r) => ROLE_TEXT[r].opens },
  { key: 'accounts', header: 'Accounts', render: () => NOT_IN_DATA },
]

const ZONE_COLUMNS: Column<ZoneRow>[] = [
  { key: 'code', header: 'Ward code', render: (r) => r.zone_code },
  { key: 'name', header: 'Ward', render: (r) => r.name },
]

function Body({ data }: { data: Showcase }) {
  const { manifest, zones, leaderboard } = data
  const council: { name: string; id: string; boundaries: string; synthetic: string }[] = [
    {
      name: manifest.council.name,
      id: manifest.council.id,
      boundaries: manifest.boundary_version,
      synthetic: manifest.synthetic ? 'Yes' : 'No',
    },
  ]
  const thresholds: Fact[] = [
    { name: 'Suppression threshold (k)', value: String(manifest.suppression_k) },
    { name: 'Lowest threshold of the contract', value: String(SUPPRESSION_K) },
    { name: 'Councils needed for a council position', value: String(MIN_COUNCILS_FOR_POSITION) },
    { name: 'Accounts needed for the accounts board', value: String(MIN_ACCOUNTS_FOR_BOARD) },
  ]

  return (
    <>
      <p role="note" className="rounded-tc-md bg-tc-brand-soft px-4 py-3 font-semibold text-tc-brand-ink">
        Read only in the showcase. Nothing on this page can be changed here.
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Council" caption="This council only. The Worker gives each sign-in one council.">
            <DataTable
              caption="Council"
              columns={[
                { key: 'name', header: 'Council', render: (r) => r.name },
                { key: 'id', header: 'Id', render: (r) => r.id },
                { key: 'boundaries', header: 'Boundaries', render: (r) => r.boundaries },
                { key: 'synthetic', header: 'Synthetic', render: (r) => r.synthetic },
              ]}
              rows={council}
              rowKey={(r) => r.id}
              className="mt-3"
            />
          </Card>
          <Card title="Accredited officials" caption="Roles and counts only. The dashboard never shows the name of an official.">
            <DataTable caption="Accredited officials" columns={ROLE_COLUMNS} rows={ROLES} rowKey={(r) => r} className="mt-3" />
          </Card>
          <Card title="Thresholds" caption="From the manifest of this snapshot and from the contract.">
            <DataTable caption="Thresholds" columns={FACT_COLUMNS} rows={thresholds} rowKey={(r) => r.name} className="mt-3" />
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-semibold">Accounts board</span>
              <Badge tone="neutral">{leaderboard.accounts.enabled ? 'On' : 'Off'}</Badge>
              <span className="text-tc-brand-body">Off until owner decision D-35 and the DPIA.</span>
            </p>
          </Card>
          <Card title="Change record">
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-tc-md bg-tc-brand-soft p-4">
              {NOT_IN_DATA}
              <span className="text-tc-brand-body">No snapshot file records changes to these settings.</span>
            </div>
          </Card>
        </div>
        <Card
          title="Zones"
          caption={`${zones.zones.length} wards, boundaries ${zones.boundary_version}. Events with no ward count under "Area not known".`}
        >
          <DataTable caption="Zones" columns={ZONE_COLUMNS} rows={zones.zones} rowKey={(r) => r.zone_code} className="mt-3" />
        </Card>
      </div>
    </>
  )
}

/** S13 Admin. For TruCycle staff only. Read only in the showcase (R-23). */
export function S13Admin() {
  return (
    <StaffScreen title="Admin" lead="The settings of this council. Read only.">
      {(data) => <Body data={data} />}
    </StaffScreen>
  )
}
