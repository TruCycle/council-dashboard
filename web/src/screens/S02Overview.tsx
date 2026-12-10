import { cell } from '@council/contracts'
import type { Cell, ZoneRow } from '@council/contracts'
import { Link } from 'react-router-dom'
import { outcomeParts, sharePercent } from '../data/outcomeParts'
import type { Showcase } from '../data/source'
import { formatCount } from '../lib/format'
import { Card, DataTable, LabelKey, OutcomeBar, StateCell, StatTile, TEXT_LINK, type Column } from '../parts'
import { Screen } from './Screen'

interface OutcomeLine {
  id: string
  label: string
  cell: Cell
  share: number | null
}

const OUTCOME_COLUMNS: Column<OutcomeLine>[] = [
  { key: 'label', header: 'Outcome', render: (r) => r.label },
  { key: 'items', header: 'Items', numeric: true, render: (r) => <StateCell cell={r.cell} /> },
  {
    key: 'share',
    header: 'Share',
    numeric: true,
    render: (r) => (r.share === null ? <StateCell cell={cell.noFigure()} /> : `${r.share}%`),
  },
]

const ZONE_COLUMNS: Column<ZoneRow>[] = [
  { key: 'zone', header: 'Zone', render: (r) => r.name },
  { key: 'listed', header: 'Listed', numeric: true, render: (r) => <StateCell cell={r.measures.listed} /> },
  { key: 'handed', header: 'Handed over', numeric: true, render: (r) => <StateCell cell={r.measures.handed_over} /> },
]

const LINK_ROW = `${TEXT_LINK} -my-3 inline-flex min-h-11 items-center`

function Body({ data }: { data: Showcase }) {
  const { counts, rates } = data.overview
  const listed = counts.C1
  const parts = outcomeParts(counts)
  const lines: OutcomeLine[] = parts.map((p) => ({ ...p, share: sharePercent(p.cell, listed) }))
  const total: OutcomeLine = { id: 'C1', label: 'Listed', cell: listed, share: sharePercent(listed, listed) }
  const sum = parts.reduce((n, p) => n + (p.cell.state === 'value' ? p.cell.value : 0), 0)
  const addsUp =
    listed.state === 'value' &&
    sum === listed.value &&
    parts.every((p) => p.cell.state === 'value' || p.cell.state === 'zero' || p.cell.state === 'not_captured')

  const reports = data.flytipping.trend.at(-1)?.reports ?? cell.noFigure()
  const cleared = data.flytipping.clearance?.[0]
  const peer = rates.peer_handover.percent

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatTile
          label="Listed"
          cell={listed}
          tone="tinted"
          definitionTo="/definitions"
          caption="Items listed in the week, in your council area"
        />
        <StatTile
          label="Handed over (recorded)"
          cell={counts.C3}
          definitionTo="/definitions"
          caption={`Neighbour to neighbour.${peer === null ? '' : ` ${peer}% of listed items`}`}
        />
        <div className="grid md:col-span-2 xl:col-span-1">
          <StatTile
            label="Fly-tipping reports"
            cell={reports}
            tone="dark"
            caption={`Reported by residents this week.${
              cleared ? ` ${cleared.label}: ${formatCount(cleared.value)}, from your council upload.` : ''
            }`}
          >
            <Link to="/fly-tipping" className={`${LINK_ROW} !-mb-3 !mt-0 !text-tc-brand-surface`}>
              Open fly-tipping
            </Link>
          </StatTile>
        </div>
      </div>

      <Card
        title={
          listed.state === 'value'
            ? `Where the ${formatCount(listed.value)} listed items are now`
            : 'Where the listed items are now'
        }
        caption={`Each item has one outcome.${addsUp && listed.state === 'value' ? ` The parts add up to ${formatCount(listed.value)}.` : ''}`}
        action={
          <Link to="/outcomes" className={LINK_ROW}>
            Open outcomes
          </Link>
        }
      >
        <OutcomeBar segments={parts} className="mt-4" />
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card title="Outcomes this week" caption="The same data as a table.">
          <DataTable
            caption="Outcomes this week"
            columns={OUTCOME_COLUMNS}
            rows={lines}
            rowKey={(r) => r.id}
            footer={total}
            className="mt-3"
          />
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="By zone" caption="Listed items. Open Zones for more.">
            <DataTable
              caption="By zone"
              columns={ZONE_COLUMNS}
              rows={data.zones.zones}
              rowKey={(r) => r.zone_code}
              className="mt-3"
            />
          </Card>
          <Card title="What the labels mean">
            <LabelKey className="mt-3" />
          </Card>
        </div>
      </div>
    </>
  )
}

/** S2 Overview. */
export function S02Overview() {
  return (
    <Screen title="Overview" lead="What happened to items listed in your area this week.">
      {(data) => <Body data={data} />}
    </Screen>
  )
}
