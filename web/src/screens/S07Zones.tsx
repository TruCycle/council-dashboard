import { ZONE_MEASURES } from '@council/contracts'
import type { Cell, ZoneMeasure } from '@council/contracts'
import { useState } from 'react'
import { useBoundary } from '../data/boundary'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { classNames } from '../lib/classNames'
import { CAPTION, Card, DataTable, LabelKey, LinkButton, LoadErrorCard, LoadingState, StateCell, type Column } from '../parts'
import { MapKey, ZoneMap, type MapWard } from '../parts/ZoneMap'
import { Picker } from './Picker'
import { Screen } from './Screen'
import { ALL_ZONES, AREA_NOT_KNOWN, filterZoneRows, zoneOptions } from './zoneFilter'

export const MEASURE_LABELS: Record<ZoneMeasure, string> = {
  listed: 'Listed',
  handed_over: 'Handed over',
  flytipping_reports: 'Fly-tipping reports',
  recycling_point_use: 'Recycling point use',
}

/** The keyboard path of S7, said on the screen. */
export const KEYBOARD_PATH = 'Keyboard and screen reader: use the table. It has the same figures as the map.'

const CHIP = 'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors'
const chipClasses = (on: boolean) =>
  classNames(
    CHIP,
    on
      ? 'border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface'
      : 'border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft',
  )

interface TableRow {
  key: string
  name: string
  /** Null for "Area not known": it is not on the map and cannot be selected. */
  zoneCode: string | null
  measures: Record<ZoneMeasure, Cell>
}

function MapCard({ data, wards, measure, selected, onSelect }: {
  data: Showcase
  wards: MapWard[]
  measure: ZoneMeasure
  selected: string | null
  onSelect: (code: string) => void
}) {
  const { state, retry } = useBoundary(
    data.manifest.snapshot_id,
    data.zones.zones.map((z) => z.zone_code),
  )
  return (
    <Card title="Map of wards" caption={KEYBOARD_PATH}>
      <p className={`${CAPTION} mt-1`}>
        Shaded by {MEASURE_LABELS[measure].toLowerCase()}, in five steps. &quot;Area not known&quot; is in the table only.
      </p>
      <div className="mt-3">
        {state.status === 'loading' ? <LoadingState label="Loading the map" /> : null}
        {state.status === 'error' ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : null}
        {state.status === 'ready' ? (
          <>
            <ZoneMap
              boundary={state.boundary}
              wards={wards}
              measureLabel={MEASURE_LABELS[measure]}
              selected={selected}
              onSelect={onSelect}
            />
            <MapKey wards={wards} className="mt-3" />
          </>
        ) : null}
      </div>
    </Card>
  )
}

function SelectedWard({ row }: { row: TableRow | undefined }) {
  return (
    <Card title="Selected ward">
      {row ? (
        <>
          <p className="mt-2 font-semibold text-tc-brand-ink">{row.name}</p>
          <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
            {ZONE_MEASURES.map((m) => (
              <div key={m} className="contents">
                <dt className="text-tc-brand-body">{MEASURE_LABELS[m]}</dt>
                <dd className="text-right font-semibold">
                  <StateCell cell={row.measures[m]} />
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="mt-2 text-tc-brand-body">No ward is selected. Select a ward on the map, or with its name in the table.</p>
      )}
    </Card>
  )
}

function Body({ data }: { data: Showcase }) {
  const [measure, setMeasure] = useState<ZoneMeasure>('listed')
  const [tableOnly, setTableOnly] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [zone, setZone] = useState(ALL_ZONES)

  const rows: TableRow[] = [
    ...data.zones.zones.map((z) => ({ key: z.zone_code, name: z.name, zoneCode: z.zone_code, measures: z.measures })),
    { key: AREA_NOT_KNOWN, name: 'Area not known', zoneCode: null, measures: data.zones.unknown_area },
  ]
  const shownRows = filterZoneRows(rows, zone, (r) => r.key)
  const wards: MapWard[] = data.zones.zones.map((z) => ({ zone_code: z.zone_code, name: z.name, cell: z.measures[measure] }))

  const columns: Column<TableRow>[] = [
    {
      key: 'ward',
      header: 'Ward',
      render: (r) =>
        r.zoneCode === null ? (
          r.name
        ) : (
          <button
            type="button"
            aria-pressed={r.zoneCode === selected}
            onClick={() => setSelected(r.zoneCode)}
            className={classNames(
              '-my-3 inline-flex min-h-11 items-center whitespace-nowrap text-left font-semibold text-tc-brand-deep underline underline-offset-4 hover:text-tc-brand-ink',
              r.zoneCode === selected && 'decoration-2',
            )}
          >
            {r.name}
          </button>
        ),
    },
    ...ZONE_MEASURES.map(
      (m): Column<TableRow> => ({ key: m, header: MEASURE_LABELS[m], numeric: true, render: (r) => <StateCell cell={r.measures[m]} /> }),
    ),
  ]

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Measure on the map" className="flex flex-wrap gap-2">
          {ZONE_MEASURES.map((m) => (
            <button key={m} type="button" aria-pressed={m === measure} onClick={() => setMeasure(m)} className={chipClasses(m === measure)}>
              {MEASURE_LABELS[m]}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={tableOnly} onClick={() => setTableOnly((on) => !on)} className={chipClasses(tableOnly)}>
          Table only
        </button>
      </div>

      {/* The map and the selected ward side by side; the table with the same figures directly under the map. */}
      <div className={classNames('grid items-start gap-4', !tableOnly && 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}>
        {tableOnly ? null : (
          <MapCard data={data} wards={wards} measure={measure} selected={selected} onSelect={setSelected} />
        )}
        <SelectedWard row={rows.find((r) => r.zoneCode !== null && r.zoneCode === selected)} />
      </div>
      <Card
        title="Wards in a table"
        caption="The four measures of each ward. Select a ward with its name."
        action={
          // The export of S10: made in the browser from the loaded files, hidden cells stay hidden.
          <LinkButton to="/exports?content=zones" variant="secondary">
            Export the zones as CSV
          </LinkButton>
        }
      >
        <Picker label="Zone" options={zoneOptions(data.zones)} value={zone} onPick={setZone} className="mt-3" />
        <DataTable caption="Wards in a table" columns={columns} rows={shownRows} rowKey={(r) => r.key} className="mt-3" />
        <LabelKey className="mt-4" />
      </Card>
    </>
  )
}

/** S7 Zones. */
export function S07Zones() {
  return (
    <Screen title="Zones" lead="Four weekly measures for each ward of your council area, on a map and in a table.">
      {(data, retry) =>
        screenIsUnsafe(data, 'S7') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
