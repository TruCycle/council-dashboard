// The CSV export of the current snapshot (screen S10). It is made in the
// browser from the files that are already loaded: no request is sent.
//
// - Only published cells are written. A cell is written from its state: a
//   whole number, "At least <n>", or a word. A suppressed cell is the word
//   "Suppressed", never a number.
// - The same guards as the screens apply (data/guards.ts): a screen that the
//   guard hides is "Hidden on this view", and so is a hidden zone column.
// - No figure is added, taken away or made here.
// - Council-supplied figures are not in this file. It holds TruCycle data only.
// - Each field that a spreadsheet could run as a formula starts with a quote
//   mark ('), so it is shown as text. The check (isSpreadsheetFormulaCell)
//   also finds the full-width signs and a tab, CR or LF in the leading space.
import { COUNT_IDS, COUNT_LABELS, isSpreadsheetFormulaCell, OUTCOME_COUNT_IDS } from '@council/contracts'
import type { Cell, CountId } from '@council/contracts'
import { screenIsUnsafe, unsafeLineNames, unsafeZoneColumns, type GuardedScreen, type GuardedZoneColumn } from '../data/guards'
import type { Showcase } from '../data/showcase'

export const SNAPSHOT_CSV_HEADER = ['section', 'line', 'measure', 'figure'] as const

export const HIDDEN = 'Hidden on this view'

/** The tables that the file can hold (the content picker of S10). */
export type ExportContent = 'all' | 'counts' | 'outcomes' | 'zones'

export const EXPORT_CONTENTS: readonly { value: ExportContent; label: string }[] = [
  { value: 'all', label: 'All tables' },
  { value: 'counts', label: 'Counts' },
  { value: 'outcomes', label: 'Outcomes by item type' },
  { value: 'zones', label: 'Zones' },
]

/** The content of a value of the address (`?content=`). Any other value is "all". */
export function exportContent(value: string | null): ExportContent {
  return EXPORT_CONTENTS.find((c) => c.value === value)?.value ?? 'all'
}

export interface ExportGuard {
  /** The screens whose figures are hidden. */
  screens: ReadonlySet<GuardedScreen>
  /** The zone columns whose figures are hidden. */
  zoneColumns: ReadonlySet<GuardedZoneColumn>
}

/** The guard of the screens, for this snapshot. */
export function exportGuard(data: Showcase): ExportGuard {
  const unsafe = unsafeLineNames(data)
  const screens = (['S2', 'S3', 'S4'] as const).filter((s) => screenIsUnsafe(data, s, unsafe))
  return { screens: new Set(screens), zoneColumns: unsafeZoneColumns(data, unsafe) }
}

/** The text of one published cell. It reads only the fields of its state. */
export function cellText(c: Cell): string {
  switch (c.state) {
    case 'value':
      return String(c.value)
    case 'zero':
      return '0'
    case 'partial_total':
      return `At least ${c.at_least}`
    case 'suppressed':
      return 'Suppressed'
    case 'not_captured':
      return 'Not captured'
    case 'no_figure':
      return 'No figure'
  }
}

/** One CSV field: a formula is made text, then the field is quoted when it must be. */
export function csvField(text: string): string {
  const safe = isSpreadsheetFormulaCell(text) ? `'${text}` : text
  return /[",\r\n\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

type Row = readonly [section: string, line: string, measure: string, figure: string]

function countRows(section: string, counts: Record<CountId, Cell>): Row[] {
  return COUNT_IDS.map((id): Row => [section, COUNT_LABELS[id], 'Items', cellText(counts[id])])
}

function hidden(section: string): Row[] {
  return [[section, '', '', HIDDEN]]
}

/**
 * The rows of the export, header row first. `content` keeps the About rows
 * and the rows of one table: the same rows as in the full file, no other.
 */
export function snapshotRows(data: Showcase, guard: ExportGuard = exportGuard(data), content: ExportContent = 'all'): Row[] {
  const has = (table: Exclude<ExportContent, 'all'>) => content === 'all' || content === table
  const { manifest, overview, outcomes, zones } = data
  const rows: Row[] = [
    SNAPSHOT_CSV_HEADER,
    ['About this file', 'Council', '', manifest.council.name],
    ['About this file', 'Snapshot', '', manifest.snapshot_id],
    ['About this file', 'Week starting', '', manifest.week_start],
    ['About this file', 'Published at', '', manifest.published_at],
    ['About this file', 'Method version', '', manifest.method_version],
    ['About this file', 'Data', '', manifest.synthetic ? 'Synthetic data' : 'Live data'],
    [
      'About this file',
      'Rule',
      '',
      'Published figures only. A suppressed figure shows the word Suppressed. Council-supplied figures are not in this file.',
    ],
  ]

  const counts = 'Counts this week'
  if (has('counts')) rows.push(...(guard.screens.has('S2') ? hidden(counts) : countRows(counts, overview.counts)))

  if (has('counts') && overview.previous_week) {
    const before = 'Counts the week before'
    rows.push(...(guard.screens.has('S4') ? hidden(before) : countRows(before, overview.previous_week)))
  }

  const byType = 'Outcomes by item type'
  if (!has('outcomes')) {
    // Not in this file.
  } else if (guard.screens.has('S3')) rows.push(...hidden(byType))
  else {
    for (const row of [...outcomes.rows, outcomes.total]) {
      rows.push([byType, row.category, COUNT_LABELS.C1, cellText(row.listed)])
      for (const id of OUTCOME_COUNT_IDS) rows.push([byType, row.category, COUNT_LABELS[id], cellText(row.outcomes[id])])
    }
  }

  const zoneMeasures: [GuardedZoneColumn, string][] = [
    ['listed', 'Listed'],
    ['handed_over', 'Handed over'],
  ]
  const zoneLines = [...zones.zones.map((z) => [z.name, z.measures] as const), ['Area not known', zones.unknown_area] as const]
  for (const [name, measures] of has('zones') ? zoneLines : []) {
    for (const [measure, label] of zoneMeasures) {
      rows.push(['Zones', name, label, guard.zoneColumns.has(measure) ? HIDDEN : cellText(measures[measure])])
    }
  }
  return rows
}

/** The CSV text: UTF-8 with a byte order mark (for spreadsheets), CRLF line ends. */
export function snapshotCsv(data: Showcase, guard?: ExportGuard, content: ExportContent = 'all'): string {
  const lines = snapshotRows(data, guard, content).map((row) => row.map(csvField).join(','))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function snapshotFileName(data: Showcase, content: ExportContent = 'all'): string {
  return `trucycle-council-snapshot_${data.manifest.snapshot_id}${content === 'all' ? '' : `_${content}`}.csv`
}
