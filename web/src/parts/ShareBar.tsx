import type { Cell } from '@council/contracts'
import { StateCell } from './StateCell'

interface ShareBarProps {
  readonly label: string
  readonly cell: Cell
  /** 0 to 100, or null when no share is published. The bar is then empty. */
  readonly percent: number | null
}

/** One row of a funnel: label, figure, share, and a bar of the share. */
export function ShareBar({ label, cell, percent }: ShareBarProps) {
  const width = percent === null ? 0 : Math.max(0, Math.min(100, percent))
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <span>{label}</span>
        <span className="text-right">
          <StateCell cell={cell} className="font-semibold" />
          {percent === null ? null : <span className="ml-1.5 text-[13px] text-tc-brand-muted tabular-nums">{percent}%</span>}
        </span>
      </div>
      <div aria-hidden="true" className="mt-1.5 h-3 overflow-hidden rounded-full border border-tc-brand-control bg-tc-brand-soft">
        <div data-fill className="h-full rounded-full bg-tc-brand-deep" style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}
