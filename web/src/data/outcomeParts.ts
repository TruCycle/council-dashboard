import { cell, COUNT_LABELS } from '@council/contracts'
import type { Cell, CountId, OutcomeCountId } from '@council/contracts'

export type PartTone = 'deep' | 'muted' | 'mint' | 'track' | 'line' | 'dashed'

export interface OutcomePart {
  id: OutcomeCountId | 'rest'
  label: string
  cell: Cell
  tone: PartTone
}

/** The order of the bar: the handovers first, the open items last. */
const ORDER: [OutcomeCountId, PartTone][] = [
  ['C3', 'deep'],
  ['C8', 'muted'],
  ['C4', 'mint'],
  ['C5', 'line'],
  ['C6', 'track'],
]

function published(c: Cell): number | null {
  if (c.state === 'value') return c.value
  if (c.state === 'zero') return 0
  return null
}

/**
 * The parts of the listed items, for the outcome bar and for its table.
 *
 * When an outcome is not captured, the published parts do not add up to the
 * listed count. The rest is then shown as "Outcome not captured". The rest is
 * worked out only when no cell is suppressed: a subtraction must never reveal
 * a suppressed count.
 */
export function outcomeParts(counts: Record<CountId, Cell>): OutcomePart[] {
  const parts: OutcomePart[] = ORDER.map(([id, tone]) => ({ id, label: COUNT_LABELS[id], cell: counts[id], tone }))
  const listed = counts.C1
  const cells = parts.map((p) => p.cell)
  const safe = cells.every((c) => c.state === 'value' || c.state === 'zero' || c.state === 'not_captured')
  const someNotCaptured = cells.some((c) => c.state === 'not_captured')
  if (listed.state === 'value' && safe && someNotCaptured) {
    const rest = listed.value - cells.reduce((sum, c) => sum + (published(c) ?? 0), 0)
    if (rest > 0) parts.push({ id: 'rest', label: 'Outcome not captured', cell: cell.value(rest), tone: 'dashed' })
  }
  return parts
}

/** A whole-number share, or null when a figure is not published. */
export function sharePercent(part: Cell, whole: Cell): number | null {
  const n = published(part)
  const d = published(whole)
  if (n === null || d === null || d === 0) return null
  return Math.round((n / d) * 100)
}
