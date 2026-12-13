import { cell } from '@council/contracts'
import type { Cell, ZoneMeasure } from '@council/contracts'
import { useState } from 'react'
import { AppLink } from '../parts/AppLink'
import { screenIsUnsafe, unsafeLineNames, unsafeZoneColumns, type GuardedZoneColumn } from '../data/guards'
import { outcomeParts, sharePercent } from '../data/outcomeParts'
import type { Showcase } from '../data/source'
import { formatCount } from '../lib/format'
import { CAPTION, Card, DataTable, DefinitionLinks, definitionPath, LabelKey, LoadErrorCard, OutcomeBar, StateCell, StatTile, TEXT_LINK, type Column } from '../parts'
import { Picker } from './Picker'
import { Screen } from './Screen'
import { ALL_ZONES, AREA_NOT_KNOWN, filterZoneRows, zoneOptions } from './zoneFilter'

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

interface ZoneLine {
  key: string
  name: string
  measures: Record<ZoneMeasure, Cell>
}

/** The zone table shows the first wards only. The Zones screen shows them all. */
const ZONE_ROW_LIMIT = 6
const LINK_ROW = `${TEXT_LINK} -my-3 inline-flex min-h-11 items-center`

function zoneColumns(unsafe: Set<GuardedZoneColumn>): Column<ZoneLine>[] {
  // A column that could give away a suppressed figure shows no figure at all.
  const figure = (measure: GuardedZoneColumn, label: string) => (r: ZoneLine) =>
    unsafe.has(measure) ? (
      <AppLink to="/zones" className={`${TEXT_LINK} -my-3 inline-block py-3 font-medium`}>
        Open Zones<span className="sr-only">: {label} in {r.name}</span>
      </AppLink>
    ) : (
      <StateCell cell={r.measures[measure]} />
    )
  return [
    { key: 'zone', header: 'Zone', render: (r) => r.name },
    { key: 'listed', header: 'Listed', numeric: true, render: figure('listed', 'Listed') },
    { key: 'handed', header: 'Handed over', numeric: true, render: figure('handed_over', 'Handed over') },
  ]
}

function Body({ data, retry }: { data: Showcase; retry: () => void }) {
  const [zone, setZone] = useState(ALL_ZONES)
  // The guard of contract 1.2 on every line of S2, S3 and S4 together. When a
  // line other than a zone column gives away a hidden figure, no figure is shown.
  const unsafeLines = unsafeLineNames(data)
  if (screenIsUnsafe(data, 'S2', unsafeLines)) return <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} />
  const { counts, rates } = data.overview
  const listed = counts.C1
  const parts = outcomeParts(counts)
  const lines: OutcomeLine[] = parts.map((p) => ({ ...p, share: sharePercent(p.cell, listed) }))
  const total: OutcomeLine = { id: 'C1', label: 'Listed', cell: listed, share: sharePercent(listed, listed) }

  // TruCycle reports only. A council figure is never shown in this tile.
  const reports = data.flytipping.trend.at(-1)?.reports ?? cell.noFigure()
  const peer = rates.peer_handover.percent

  const unsafe = unsafeZoneColumns(data, unsafeLines)
  const allZoneRows: ZoneLine[] = [
    ...data.zones.zones.map((z) => ({ key: z.zone_code, name: z.name, measures: z.measures })),
    { key: AREA_NOT_KNOWN, name: 'Area not known', measures: data.zones.unknown_area },
  ]
  // All zones: the first wards and "Area not known". One zone: that row only.
  const zoneRows: ZoneLine[] =
    zone === ALL_ZONES
      ? [...allZoneRows.slice(0, Math.min(ZONE_ROW_LIMIT, data.zones.zones.length)), allZoneRows.at(-1)!]
      : filterZoneRows(allZoneRows, zone, (r) => r.key)

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatTile
          label="Listed"
          cell={listed}
          tone="tinted"
          definitionTo={definitionPath('C1')}
          caption="Items listed in the week, in your council area"
        />
        <StatTile
          label="Handed over (recorded)"
          cell={counts.C3}
          definitionTo={definitionPath('C3')}
          caption={`Neighbour to neighbour.${peer === null ? '' : ` ${peer}% of listed items`}`}
        />
        <div className="grid md:col-span-2 xl:col-span-1">
          <StatTile label="Fly-tipping reports" cell={reports} tone="dark" caption="Reported by residents in the TruCycle app this week.">
            <AppLink to="/fly-tipping" className={`${LINK_ROW} !-mb-3 !mt-0 !text-tc-brand-surface`}>
              Open fly-tipping
            </AppLink>
          </StatTile>
        </div>
      </div>

      <Card
        title={
          listed.state === 'value'
            ? `Where the ${formatCount(listed.value)} listed items are now`
            : 'Where the listed items are now'
        }
        caption="Each item has one outcome. The bar shows the published outcomes only."
        action={
          <AppLink to="/outcomes" className={LINK_ROW}>
            Open outcomes
          </AppLink>
        }
      >
        <OutcomeBar segments={parts} total={listed} className="mt-4" />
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
          <DefinitionLinks ids={['C1', ...parts.map((p) => p.id)]} className="mt-3" />
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="By zone"
            caption={zone === ALL_ZONES ? 'Listed items and handovers, for the first wards.' : 'Listed items and handovers, for one zone.'}
          >
            <Picker label="Zone" options={zoneOptions(data.zones)} value={zone} onPick={setZone} className="mt-3" />
            {unsafe.size > 0 ? (
              <p role="note" className="mt-3 rounded-tc-md bg-tc-brand-soft px-4 py-3 font-semibold text-tc-brand-ink">
                Some figures are hidden on this view
              </p>
            ) : null}
            <DataTable
              caption="By zone"
              columns={zoneColumns(unsafe)}
              rows={zoneRows}
              rowKey={(r) => r.key}
              className="mt-3"
            />
            <DefinitionLinks ids={['listed', 'handed_over']} className="mt-3" />
            <p className={`${CAPTION} mt-3`}>
              <AppLink to="/zones" className={`${TEXT_LINK} -my-3 inline-block py-3`}>
                Open Zones for all wards
              </AppLink>
            </p>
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
      {(data, retry) => <Body data={data} retry={retry} />}
    </Screen>
  )
}
