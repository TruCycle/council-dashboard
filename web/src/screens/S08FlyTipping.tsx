import { cell } from '@council/contracts'
import type { Cell, CouncilFigure } from '@council/contracts'
import { useState } from 'react'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { formatWeek } from '../lib/format'
import { Card, DataTable, definitionPath, LabelKey, LoadErrorCard, SourceBadge, StateCell, StatTile, type Column } from '../parts'
import { Picker } from './Picker'
import { Screen } from './Screen'
import { ALL_ZONES, AREA_NOT_KNOWN, filterZoneRows, zoneOptions } from './zoneFilter'

/** The exact text of the fly-tipping banner. */
export const FLYTIPPING_BANNER = 'Weekly, not live. Not for dispatch.'
/** The exact label of the council source. */
export const COUNCIL_SOURCE_LABEL = 'Council-supplied, not verified by TruCycle'

type WardRow = { key: string; name: string; reports: Cell }
type WeekRow = { week_start: string; reports: Cell }

const WARD_COLUMNS: Column<WardRow>[] = [
  { key: 'ward', header: 'Ward', render: (r) => r.name },
  { key: 'reports', header: 'Reports', numeric: true, render: (r) => <StateCell cell={r.reports} /> },
]

const WEEK_COLUMNS: Column<WeekRow>[] = [
  { key: 'week', header: 'Week', render: (r) => formatWeek(r.week_start) },
  { key: 'reports', header: 'Reports', numeric: true, render: (r) => <StateCell cell={r.reports} /> },
]

// A council figure is a plain number of the council's upload. It is shown
// as given, never through StateCell and never added to a TruCycle count.
const COUNCIL_COLUMNS: Column<CouncilFigure>[] = [
  { key: 'label', header: 'Figure', render: (r) => r.label },
  { key: 'value', header: 'Value', numeric: true, render: (r) => `${r.value.toLocaleString('en-GB')} ${r.unit}` },
  { key: 'upload', header: 'Upload', render: (r) => `${r.upload_id}, version ${r.version}` },
]

/** The Monday seven days before a Monday (a date, "2026-11-30" gives "2026-11-23"). Dates only, no figure. */
function mondayBefore(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
}

function Body({ data }: { data: Showcase }) {
  const [zone, setZone] = useState(ALL_ZONES)
  const { reports_by_zone, trend, clearance } = data.flytipping
  const wards: WardRow[] = [
    ...reports_by_zone.map((r) => ({ key: r.zone_code, name: r.name, reports: r.reports })),
    { key: AREA_NOT_KNOWN, name: 'Area not known', reports: data.zones.unknown_area.flytipping_reports },
  ]
  const shownWards = filterZoneRows(wards, zone, (r) => r.key)
  // The tiles repeat published TruCycle cells of the file. A week that the
  // trend does not have shows no figure. A council figure is never a tile.
  const reportsOf = (weekStart: string) => trend.find((w) => w.week_start === weekStart)?.reports ?? cell.noFigure()
  const weekStart = data.manifest.week_start

  return (
    <>
      <p
        role="note"
        className="rounded-tc-md border border-tc-brand-control bg-tc-brand-surface px-4 py-3 font-semibold text-tc-brand-ink"
      >
        {FLYTIPPING_BANNER}
      </p>

      <section aria-label="Fly-tipping reports in summary" className="grid gap-4 md:grid-cols-3">
        <StatTile
          label="Reports this week"
          cell={reportsOf(weekStart)}
          tone="tinted"
          definitionTo={definitionPath('flytipping_reports')}
          caption={`TruCycle app, ${formatWeek(weekStart)}`}
        />
        <StatTile
          label="Reports the week before"
          cell={reportsOf(mondayBefore(weekStart))}
          caption={`TruCycle app, ${formatWeek(mondayBefore(weekStart))}`}
        />
        <StatTile
          label="Reports with no ward"
          cell={data.zones.unknown_area.flytipping_reports}
          caption="TruCycle app, this week. In the ward table as Area not known."
        />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title="TruCycle reports by ward"
            eyebrow={<SourceBadge source="trucycle" />}
            caption="Reports that residents made in the TruCycle app this week. A report is not a confirmed incident."
          >
            <Picker label="Zone" options={zoneOptions(data.zones)} value={zone} onPick={setZone} className="mt-3" />
            <DataTable caption="TruCycle reports by ward" columns={WARD_COLUMNS} rows={shownWards} rowKey={(r) => r.key} className="mt-3" />
          </Card>
          <Card title="TruCycle reports by week" eyebrow={<SourceBadge source="trucycle" />} caption="Oldest week first.">
            <DataTable caption="TruCycle reports by week" columns={WEEK_COLUMNS} rows={trend} rowKey={(r) => r.week_start} className="mt-3" />
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Council clearance" eyebrow={<SourceBadge source="council_upload" />}>
            <p className="mt-1 font-semibold text-tc-brand-ink">{COUNCIL_SOURCE_LABEL}</p>
            {clearance && clearance.length > 0 ? (
              <DataTable
                caption="Council clearance"
                columns={COUNCIL_COLUMNS}
                rows={clearance}
                rowKey={(r) => `${r.upload_id}-${r.label}`}
                className="mt-3"
              />
            ) : (
              <p className="mt-3 text-tc-brand-body">The council uploaded no clearance data for this week.</p>
            )}
            <p className="mt-3 text-[13px] leading-5 text-tc-brand-muted">
              The two sources stay apart. A council figure and a TruCycle report count are never added.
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

/** S8 Fly-tipping. */
export function S08FlyTipping() {
  return (
    <Screen title="Fly-tipping" lead="Reports from residents in the TruCycle app, and the clearance figures of the council, side by side.">
      {(data, retry) =>
        screenIsUnsafe(data, 'S8') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
