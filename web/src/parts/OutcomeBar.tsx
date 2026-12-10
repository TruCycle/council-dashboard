import type { Cell } from '@council/contracts'
import { classNames } from '../lib/classNames'
import { describeCell, StateCell } from './StateCell'

export type BarTone = 'deep' | 'muted' | 'mint' | 'track' | 'line' | 'dashed'

export interface BarSegment {
  readonly id: string
  readonly label: string
  readonly cell: Cell
  readonly tone: BarTone
}

/** Mint is a fill only: the text on it is the dark "on mint" colour. */
const FILL: Record<BarTone, string> = {
  deep: 'bg-tc-brand-deep text-tc-brand-surface',
  muted: 'bg-tc-brand-muted text-tc-brand-surface',
  mint: 'bg-tc-brand-mint text-tc-brand-onMint',
  track: 'bg-tc-brand-track text-tc-brand-ink',
  line: 'bg-tc-brand-line text-tc-brand-ink',
  dashed: 'border border-dashed border-tc-brand-control bg-tc-brand-surface text-tc-brand-body',
}

interface OutcomeBarProps {
  readonly segments: readonly BarSegment[]
  readonly className?: string
}

/**
 * A stacked bar and its key. Only a segment with a count is drawn. The key
 * lists every segment with its state in words, so that nothing depends on
 * colour. Always show the same data in a table next to this part.
 */
export function OutcomeBar({ segments, className }: OutcomeBarProps) {
  const drawn = segments.filter((s) => s.cell.state === 'value')
  return (
    <div className={className}>
      <div aria-hidden="true" className="flex h-7 gap-0.5 overflow-hidden rounded-tc-sm">
        {drawn.map((s) =>
          s.cell.state === 'value' ? (
            <div
              key={s.id}
              style={{ flexGrow: s.cell.value, flexBasis: 0 }}
              className={classNames(
                'flex min-w-0 items-center justify-center overflow-hidden text-xs font-semibold tabular-nums',
                FILL[s.tone],
              )}
            >
              {describeCell(s.cell).visible}
            </div>
          ) : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-3.5 gap-y-2 text-[13px] leading-5 text-tc-brand-body">
        {segments.map((s) => (
          <li key={s.id} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={classNames('h-3 w-3 flex-none rounded-[3px]', FILL[s.tone])} />
            <span>{s.label}</span>
            <StateCell cell={s.cell} />
          </li>
        ))}
      </ul>
    </div>
  )
}
