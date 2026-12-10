import type { Cell } from '@council/contracts'
import { classNames } from '../lib/classNames'
import { describeCell, StateCell } from './StateCell'

export type BarTone = 'deep' | 'muted' | 'mint' | 'soft' | 'control'

export interface BarSegment {
  readonly id: string
  readonly label: string
  readonly cell: Cell
  readonly tone: BarTone
}

/**
 * Each fill has an edge of 3:1 or more against the white card: the fill
 * itself (deep, muted, control) or a `control` border (mint, soft). Mint is a
 * fill only: the text on it is the dark "on mint" colour. The text of the key
 * carries the meaning, not the colour.
 */
const FILL: Record<BarTone, string> = {
  deep: 'bg-tc-brand-deep text-tc-brand-surface',
  muted: 'bg-tc-brand-muted text-tc-brand-surface',
  mint: 'border border-tc-brand-control bg-tc-brand-mint text-tc-brand-onMint',
  soft: 'border border-tc-brand-control bg-tc-brand-soft text-tc-brand-ink',
  control: 'bg-tc-brand-control text-tc-brand-ink',
}
const REST = 'border border-dashed border-tc-brand-control bg-tc-brand-surface'

/** The key entry of the part of the track with no segment. It has no figure. */
export const REST_LABEL = 'Not captured or not shown'

interface OutcomeBarProps {
  readonly segments: readonly BarSegment[]
  /** The whole of the bar: the published count that the parts belong to. */
  readonly total: Cell
  readonly className?: string
}

/**
 * A stacked bar and its key. Only a published part is drawn, as its share of
 * the published total. The rest of the track is neutral and has no number:
 * the web app never works out a figure by subtraction. The key lists every
 * part with its state in words. Always show the same data in a table next to
 * this part.
 */
export function OutcomeBar({ segments, total, className }: OutcomeBarProps) {
  const whole = total.state === 'value' ? total.value : null
  return (
    <div className={className}>
      <div data-track aria-hidden="true" className={classNames('flex h-7 gap-0.5 overflow-hidden rounded-tc-sm', REST)}>
        {segments.map((s) =>
          whole !== null && s.cell.state === 'value' ? (
            <div
              key={s.id}
              data-segment={s.id}
              style={{ width: `${(s.cell.value / whole) * 100}%` }}
              className={classNames(
                'flex min-w-0 flex-none items-center justify-center overflow-hidden text-xs font-semibold tabular-nums',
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
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={classNames('h-3 w-3 flex-none rounded-[3px]', REST)} />
          <span>{REST_LABEL}</span>
        </li>
      </ul>
    </div>
  )
}
