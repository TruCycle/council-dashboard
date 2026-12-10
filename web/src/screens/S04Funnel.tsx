import { cell, COUNT_LABELS } from '@council/contracts'
import type { Cell, CountId } from '@council/contracts'
import { sharePercent } from '../data/outcomeParts'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { formatCount, formatWeek } from '../lib/format'
import { Card, DataTable, DefinitionLinks, LabelKey, LoadErrorCard, ShareBar, StateCell, StatTile, type Column } from '../parts'
import { ZoneFilter } from '../parts/ZoneFilter'
import { Screen } from './Screen'

interface WeekRow {
  week: string
  counts: Record<CountId, Cell>
}

function countColumn(id: CountId, header: string = COUNT_LABELS[id]): Column<WeekRow> {
  return { key: id, header, numeric: true, render: (r) => <StateCell cell={r.counts[id]} /> }
}

const WEEK_COLUMNS: Column<WeekRow>[] = [
  { key: 'week', header: 'Listing week', render: (r) => r.week },
  countColumn('C1'),
  countColumn('C7'),
  countColumn('C3'),
  countColumn('C8'),
  countColumn('C6', 'Still open at cut-off'),
]

/** The Monday of the week before `weekStart`. */
function weekBefore(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
}

function Body({ data }: { data: Showcase }) {
  const { stages } = data.funnel
  const listed = stages.find((s) => s.count_id === 'C1')?.cell ?? data.overview.counts.C1
  const weekStart = data.manifest.week_start
  const weeks: WeekRow[] = [{ week: formatWeek(weekStart, false), counts: data.overview.counts }]
  if (data.overview.previous_week) {
    weeks.push({ week: formatWeek(weekBefore(weekStart), false), counts: data.overview.previous_week })
  }

  return (
    <>
      <ZoneFilter data={data} />
      <div className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Card
          title="Stages"
          caption={
            listed.state === 'value'
              ? `Each bar is a share of the ${formatCount(listed.value)} listed items.`
              : 'Each bar is a share of the listed items.'
          }
        >
          <ol className="mt-4 flex flex-col gap-4">
            {stages.map((stage) => (
              <li key={stage.count_id}>
                <ShareBar label={COUNT_LABELS[stage.count_id]} cell={stage.cell} percent={sharePercent(stage.cell, listed)} />
              </li>
            ))}
          </ol>
          <DefinitionLinks ids={stages.map((s) => s.count_id)} className="mt-4" />
          <LabelKey className="mt-4" />
        </Card>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
          <StatTile
            label="Median time, listed to matched"
            cell={cell.noFigure()}
            caption="The weekly snapshot has no time figure."
          />
          <StatTile
            label="Median time, matched to handed over"
            cell={cell.noFigure()}
            caption="The weekly snapshot has no time figure."
          />
        </div>
      </div>

      <Card title="Week by week" caption="Fixed weeks only. No free date range in the first release.">
        <DataTable caption="Week by week" columns={WEEK_COLUMNS} rows={weeks} rowKey={(r) => r.week} className="mt-3" />
        <DefinitionLinks ids={WEEK_COLUMNS.slice(1).map((c) => c.key)} className="mt-3" />
      </Card>
    </>
  )
}

/** S4 Rehome funnel. */
export function S04Funnel() {
  return (
    <Screen title="Rehome funnel" lead="How far listed items went this week. A stage is not an outcome.">
      {(data, retry) => (screenIsUnsafe(data, 'S4') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />)}
    </Screen>
  )
}
