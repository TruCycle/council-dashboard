import { cell } from '@council/contracts'
import type { Rate, RankRow } from '@council/contracts'
import { DataTable, type Column } from './DataTable'
import { StateCell } from './StateCell'

/**
 * The percent of a rate, or null. A rate shows only when both of its parts
 * are published values and the file gives a percent. The web app does not
 * work out a percent itself.
 */
export function ratePercent(rate: Rate): number | null {
  if (rate.numerator.state !== 'value' || rate.denominator.state !== 'value') return null
  return rate.percent
}

function RateCell({ rate }: { rate: Rate }) {
  const percent = ratePercent(rate)
  if (percent === null) return <StateCell cell={cell.noFigure()} />
  return <span className="tabular-nums">{`${percent}%`}</span>
}

function columns(labelHeader: string): Column<RankRow>[] {
  return [
    { key: 'rank', header: 'Rank', numeric: true, render: (r) => r.rank },
    { key: 'label', header: labelHeader, render: (r) => r.label },
    { key: 'listed', header: 'Listed', numeric: true, render: (r) => <StateCell cell={r.measures.listed} /> },
    { key: 'handed', header: 'Handed over', numeric: true, render: (r) => <StateCell cell={r.measures.handed_over} /> },
    { key: 'rate', header: 'Handover rate', numeric: true, render: (r) => <RateCell rate={r.handover_rate} /> },
  ]
}

interface RankTableProps {
  /** The name of the table. A screen reader says it. */
  readonly caption: string
  /** The header of the name column, for example "Zone". */
  readonly labelHeader: string
  /** The rows in rank order, as the file gives them. */
  readonly rows: readonly RankRow[]
  readonly className?: string
}

/**
 * A ranked table: rank, name, listed, handed over and handover rate. Each
 * figure goes through StateCell. The rank is the row header.
 */
export function RankTable({ caption, labelHeader, rows, className }: RankTableProps) {
  return (
    <DataTable
      caption={caption}
      columns={columns(labelHeader)}
      rows={rows}
      rowKey={(r) => `${r.rank} ${r.label}`}
      className={className}
    />
  )
}
