import { cell, CHANNEL_LABELS, EXCHANGE_CHANNELS } from '@council/contracts'
import type { Cell, ExchangeChannel, Flows, MaterialType } from '@council/contracts'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { formatWeek } from '../lib/format'
import { Card, DataTable, definitionPath, LabelKey, LoadErrorCard, StateCell, StatTile, type Column } from '../parts'
import { Screen } from './Screen'

/** The names of the material types of the contract (provisional list, D-39). */
export const MATERIAL_LABELS: Record<MaterialType, string> = {
  furniture: 'Furniture',
  electricals: 'Electricals',
  textiles: 'Textiles',
  wood: 'Wood',
  metal: 'Metal',
  plastics: 'Plastics',
  mixed: 'Mixed',
  other: 'Other',
}

type ChannelRow = Flows['by_channel'][number]
type MaterialRow = { key: string; label: string; by_channel: Record<ExchangeChannel, Cell>; total: Cell }
type WeekRow = Flows['frequency'][number]

const CHANNEL_COLUMNS: Column<ChannelRow>[] = [
  { key: 'channel', header: 'Channel', render: (r) => CHANNEL_LABELS[r.channel] },
  { key: 'exchanges', header: 'Exchanges', numeric: true, render: (r) => <StateCell cell={r.exchanges} /> },
]

const MATERIAL_COLUMNS: Column<MaterialRow>[] = [
  { key: 'material', header: 'Material type', render: (r) => r.label },
  ...EXCHANGE_CHANNELS.map(
    (ch): Column<MaterialRow> => ({
      key: ch,
      header: CHANNEL_LABELS[ch],
      numeric: true,
      render: (r) => <StateCell cell={r.by_channel[ch]} />,
    }),
  ),
  { key: 'total', header: 'All channels', numeric: true, render: (r) => <StateCell cell={r.total} /> },
]

const WEEK_COLUMNS: Column<WeekRow>[] = [
  { key: 'week', header: 'Week', render: (r) => formatWeek(r.week_start) },
  { key: 'exchanges', header: 'Exchanges', numeric: true, render: (r) => <StateCell cell={r.exchanges} /> },
]

function Body({ data }: { data: Showcase }) {
  const { by_channel, by_material, frequency } = data.flows
  const channelOf = (ch: ExchangeChannel) => by_channel.find((c) => c.channel === ch)?.exchanges ?? cell.noFigure()
  const rows: MaterialRow[] = by_material.map((m) => ({
    key: m.material,
    label: MATERIAL_LABELS[m.material],
    by_channel: m.by_channel,
    total: m.total,
  }))
  // The totals row repeats published figures only: each channel, and the
  // exchanges of the week (flows frequency). Nothing is added here.
  const footer: MaterialRow = {
    key: 'all',
    label: 'All materials',
    by_channel: Object.fromEntries(EXCHANGE_CHANNELS.map((ch) => [ch, channelOf(ch)])) as Record<ExchangeChannel, Cell>,
    total: frequency.find((w) => w.week_start === data.manifest.week_start)?.exchanges ?? cell.noFigure(),
  }

  return (
    <>
      {/* The four channel tiles repeat the published cell of each channel. Nothing is added. */}
      <section aria-label="Exchanges by channel this week" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {EXCHANGE_CHANNELS.map((ch, i) => (
          <StatTile
            key={ch}
            label={CHANNEL_LABELS[ch]}
            cell={channelOf(ch)}
            tone={i === 0 ? 'tinted' : 'plain'}
            definitionTo={definitionPath(`channel_${ch}`)}
            caption="Exchanges this week"
          />
        ))}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card
          title="Exchanges by channel"
          caption="Each recorded exchange of the week, by route. Resident to resident is the neighbour handover count."
        >
          <DataTable caption="Exchanges by channel" columns={CHANNEL_COLUMNS} rows={by_channel} rowKey={(r) => r.channel} className="mt-3" />
        </Card>
        <Card title="Exchanges by week" caption="Every recorded exchange of each week, all channels. Oldest week first.">
          {frequency.length > 0 ? (
            <DataTable caption="Exchanges by week" columns={WEEK_COLUMNS} rows={frequency} rowKey={(r) => r.week_start} className="mt-3" />
          ) : (
            <p className="mt-3 text-tc-brand-body">This snapshot has no weekly figures.</p>
          )}
        </Card>
      </div>

      <Card
        title="Exchanges by material type"
        caption="One row for each material type. A suppressed cell also hides one more cell, so that subtraction cannot reveal it."
      >
        {rows.length > 0 ? (
          <DataTable
            caption="Exchanges by material type"
            columns={MATERIAL_COLUMNS}
            rows={rows}
            rowKey={(r) => r.key}
            footer={footer}
            className="mt-3.5"
          />
        ) : (
          <p className="mt-3 text-tc-brand-body">This snapshot has no exchanges by material type.</p>
        )}
        <LabelKey className="mt-4" />
      </Card>
    </>
  )
}

/** S5 Exchange flows. */
export function S05Flows() {
  return (
    <Screen title="Exchange flows" lead="How items moved in the week: by channel, by material type and week by week.">
      {(data, retry) =>
        screenIsUnsafe(data, 'S5') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
