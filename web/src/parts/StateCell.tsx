import type { Cell } from '@council/contracts'
import { classNames } from '../lib/classNames'
import { formatCount } from '../lib/format'
import { badgeClasses } from './Badge'

export interface CellText {
  /** What a sighted user reads. */
  visible: string
  /** What a screen reader says. */
  spoken: string
  badge: 'notCaptured' | 'suppressed' | null
}

/** The wording of each cell state. Screen S18 shows the full list. */
export function describeCell(cell: Cell): CellText {
  switch (cell.state) {
    case 'value': {
      const text = formatCount(cell.value)
      return { visible: text, spoken: text, badge: null }
    }
    case 'zero':
      return { visible: '0', spoken: '0', badge: null }
    case 'not_captured':
      return {
        visible: 'Not captured',
        spoken: 'Not captured. The resident app does not record this yet',
        badge: 'notCaptured',
      }
    case 'suppressed':
      return { visible: 'Suppressed', spoken: 'Suppressed to protect a small group', badge: 'suppressed' }
    case 'partial_total': {
      const text = formatCount(cell.at_least)
      return { visible: `${text}+`, spoken: `At least ${text}. One or more parts are suppressed.`, badge: null }
    }
    case 'no_figure':
      return { visible: '—', spoken: 'No figure supplied', badge: null }
  }
}

interface StateCellProps {
  readonly cell: Cell
  readonly className?: string
}

/**
 * One published figure and its state. A state is never shown by colour alone
 * and never as a zero: each state has visible text and screen-reader text.
 */
export function StateCell({ cell, className }: StateCellProps) {
  const text = describeCell(cell)
  return (
    <span data-state={cell.state} className={classNames('tabular-nums', className)}>
      <span data-visible aria-hidden="true" className={text.badge ? badgeClasses(text.badge, 'font-semibold') : undefined}>
        {text.visible}
      </span>
      <span className="sr-only">{text.spoken}</span>
    </span>
  )
}
