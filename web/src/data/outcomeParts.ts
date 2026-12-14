import { COUNT_LABELS, ratePercent } from '@council/contracts'
import type { Cell, CountId, OutcomeCountId } from '@council/contracts'

export type PartTone = 'deep' | 'muted' | 'mint' | 'soft' | 'control'

export interface OutcomePart {
  id: OutcomeCountId
  label: string
  cell: Cell
  tone: PartTone
}

/** The order of the bar: the handovers first, the open items last. */
const ORDER: [OutcomeCountId, PartTone][] = [
  ['C3', 'deep'],
  ['C8', 'muted'],
  ['C4', 'mint'],
  ['C5', 'soft'],
  ['C6', 'control'],
]

/**
 * The outcome counts of the contract, in the order of the bar and its table.
 * Each cell is passed on as it is. The web app never works out a figure from
 * other figures: a subtraction could reveal a suppressed count.
 */
export function outcomeParts(counts: Record<CountId, Cell>): OutcomePart[] {
  return ORDER.map(([id, tone]) => ({ id, label: COUNT_LABELS[id], cell: counts[id], tone }))
}

function published(c: Cell): number | null {
  if (c.state === 'value') return c.value
  if (c.state === 'zero') return 0
  return null
}

/**
 * A whole-number share: one published figure divided by another. It is null
 * when a figure is not published. This is the only arithmetic of the web app.
 * It uses ratePercent of the contract (exact, an exact half rounds up), the
 * same rule as the builder and the snapshot guard.
 */
export function sharePercent(part: Cell, whole: Cell): number | null {
  const n = published(part)
  const d = published(whole)
  if (n === null || d === null || d === 0) return null
  return ratePercent(n, d)
}
