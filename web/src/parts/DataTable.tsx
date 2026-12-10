import { useEffect, useRef, useState, type ReactNode } from 'react'
import { classNames } from '../lib/classNames'

export interface Column<Row> {
  readonly key: string
  readonly header: string
  /** A numeric column is right-aligned and uses tabular figures. */
  readonly numeric?: boolean
  readonly render: (row: Row) => ReactNode
}

interface DataTableProps<Row> {
  /** The name of the table. A screen reader says it. Hidden by default. */
  readonly caption: string
  readonly captionVisible?: boolean
  /** The first column is the row header. */
  readonly columns: readonly Column<Row>[]
  readonly rows: readonly Row[]
  readonly rowKey: (row: Row) => string
  /** The total row. It goes in tfoot and is shown strong. */
  readonly footer?: Row
  readonly className?: string
}

const HEAD =
  'bg-tc-brand-soft px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-tc-brand-muted first:rounded-l-tc-sm last:rounded-r-tc-sm'
const CELL = 'px-3 py-[13px] align-middle'

function align(numeric: boolean | undefined): string {
  return numeric ? 'text-right tabular-nums' : 'text-left'
}

/** True while the content of the box is wider than the box. */
function useOverflow() {
  const ref = useRef<HTMLDivElement>(null)
  const [overflows, setOverflows] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setOverflows(box.scrollWidth > box.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  })
  return { ref, overflows }
}

/**
 * A real table. On a narrow screen it scrolls sideways inside its own box,
 * so that the page does not. The box is `relative`: the screen-reader text
 * of a cell is positioned, and it must stay inside the scrolling box.
 * The box is a named region and a tab stop only while it scrolls, so that a
 * keyboard user can scroll it and no other user gets an empty stop.
 */
export function DataTable<Row>({ caption, captionVisible, columns, rows, rowKey, footer, className }: DataTableProps<Row>) {
  const { ref, overflows } = useOverflow()

  function cells(row: Row, strong: boolean) {
    return columns.map((column, index) =>
      index === 0 ? (
        <th key={column.key} scope="row" className={classNames(CELL, align(column.numeric), strong ? 'font-semibold' : 'font-normal')}>
          {column.render(row)}
        </th>
      ) : (
        <td key={column.key} className={classNames(CELL, align(column.numeric), (strong || column.numeric) && 'font-semibold')}>
          {column.render(row)}
        </td>
      ),
    )
  }

  return (
    <div
      ref={ref}
      role={overflows ? 'region' : undefined}
      aria-label={overflows ? caption : undefined}
      tabIndex={overflows ? 0 : undefined}
      className={classNames('relative overflow-x-auto', className)}
    >
      <table className="w-full border-collapse text-sm leading-5 text-tc-brand-ink">
        <caption className={captionVisible ? 'pb-2 text-left text-[13px] leading-5 text-tc-brand-muted' : 'sr-only'}>
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={classNames(HEAD, align(column.numeric))}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr+tr]:border-t [&>tr+tr]:border-tc-brand-line">
          {rows.map((row) => (
            <tr key={rowKey(row)}>{cells(row, false)}</tr>
          ))}
        </tbody>
        {footer ? (
          <tfoot>
            <tr className="border-t border-tc-brand-line">{cells(footer, true)}</tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  )
}
