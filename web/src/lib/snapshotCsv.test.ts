import { cell, COUNT_IDS, COUNT_LABELS, type Cell } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { standin } from '../test/standin'
import { withCouncilFiles } from '../test/councilFiles'
import { cellText, csvField, EXPORT_CONTENTS, exportContent, HIDDEN, snapshotCsv, snapshotFileName, SNAPSHOT_CSV_HEADER } from './snapshotCsv'

/** A small RFC 4180 reader for the tests. */
function parse(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i++
    } else field += ch
  }
  return rows
}

function body(text: string): string[][] {
  expect(text.startsWith('\uFEFF')).toBe(true)
  expect(text.endsWith('\r\n')).toBe(true)
  return parse(text.slice(1))
}

function find(rows: string[][], section: string, line: string, measure: string): string | undefined {
  return rows.find((r) => r[0] === section && r[1] === line && r[2] === measure)?.[3]
}

describe('cellText', () => {
  it('writes each published state as a word or a whole number, never a hidden figure', () => {
    expect(cellText(cell.value(1574))).toBe('1574')
    expect(cellText(cell.zero())).toBe('0')
    expect(cellText(cell.suppressed())).toBe('Suppressed')
    expect(cellText(cell.notCaptured())).toBe('Not captured')
    expect(cellText(cell.noFigure())).toBe('No figure')
    expect(cellText(cell.partialTotal(94))).toBe('At least 94')
    // A suppressed cell that carries a number (a bad file) still writes the word only.
    expect(cellText({ state: 'suppressed', value: 3 } as unknown as Cell)).toBe('Suppressed')
  })
})

describe('csvField', () => {
  it('quotes a comma, a quote mark and a line break', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('a\nb')).toBe('"a\nb"')
  })

  it('escapes each formula prefix with a quote mark, so a spreadsheet shows it as text', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvField('+44 1')).toBe("'+44 1")
    expect(csvField('-1')).toBe("'-1")
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvField('\tx')).toBe(`"'\tx"`)
    expect(csvField('\rx')).toBe(`"'\rx"`)
    expect(csvField('  =1')).toBe("'  =1")
  })

  it('escapes the full-width and small formula signs too (review 4 minor 3)', () => {
    for (const text of ['\uFF1D1+1', '\uFF0B1', '\uFF0D1', '\uFF20SUM(A1)', '\uFE661', '\uFE621', '\uFE631', '\u22121', '\u3000\uFF1D1', '  \uFF20x']) {
      expect(csvField(text), JSON.stringify(text)).toMatch(/^"?'/)
    }
  })

  it('escapes a tab, CR or LF before the first sign, also after spaces (review 4 minor 3)', () => {
    for (const text of ['\tx', '\rx', '\nx', ' \t=1', '  \r1', ' \n@x']) {
      expect(csvField(text), JSON.stringify(text)).toMatch(/^"'/)
    }
    for (const text of ['12', 'a-w01', 'Ward one', 'a=b', 'At least 5', '']) expect(csvField(text)).toBe(text)
  })
})

describe('snapshotCsv', () => {
  it('has the header row, the snapshot, the council and the synthetic mark', () => {
    const rows = body(snapshotCsv(standin))
    expect(rows[0]).toEqual([...SNAPSHOT_CSV_HEADER])
    expect(find(rows, 'About this file', 'Snapshot', '')).toBe(standin.manifest.snapshot_id)
    expect(find(rows, 'About this file', 'Council', '')).toBe(standin.manifest.council.name)
    expect(find(rows, 'About this file', 'Data', '')).toBe('Synthetic data')
    for (const row of rows) expect(row.length).toBe(4)
  })

  it('writes each count, outcome and zone figure as published', () => {
    const rows = body(snapshotCsv(standin))
    for (const id of COUNT_IDS) {
      expect(find(rows, 'Counts this week', COUNT_LABELS[id], 'Items')).toBe(cellText(standin.overview.counts[id]))
    }
    for (const row of standin.outcomes.rows) {
      expect(find(rows, 'Outcomes by item type', row.category, 'Listed')).toBe(cellText(row.listed))
      for (const id of ['C3', 'C4', 'C5', 'C6', 'C8'] as const) {
        expect(find(rows, 'Outcomes by item type', row.category, COUNT_LABELS[id])).toBe(cellText(row.outcomes[id]))
      }
    }
    for (const zone of standin.zones.zones) {
      expect(find(rows, 'Zones', zone.name, 'Listed')).toBe(cellText(zone.measures.listed))
      expect(find(rows, 'Zones', zone.name, 'Handed over')).toBe(cellText(zone.measures.handed_over))
    }
    expect(find(rows, 'Zones', 'Area not known', 'Listed')).toBe(cellText(standin.zones.unknown_area.listed))
  })

  it('writes a suppressed cell as the word, and the stand-in has suppressed cells', () => {
    const rows = body(snapshotCsv(standin))
    const suppressed = rows.filter((r) => r[3] === 'Suppressed')
    expect(suppressed.length).toBeGreaterThan(0)
    // Every figure is a whole number, "At least <n>", or a word.
    for (const row of rows.slice(1).filter((r) => r[0] !== 'About this file')) {
      expect(row[3], row.join('|')).toMatch(/^(\d+|At least \d+|Suppressed|Not captured|No figure|Hidden on this view)$/)
    }
  })

  it('escapes a formula in a name that comes from the data', () => {
    const data = structuredClone(standin)
    data.zones.zones[0]!.name = '=HYPERLINK("http://x")'
    data.outcomes.rows[0]!.category = '@cmd'
    const text = snapshotCsv(data)
    expect(text).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(text).toContain("'@cmd")
    const rows = body(text)
    expect(rows.some((r) => r.some((f) => /^[=+\-@\t\r]/.test(f)))).toBe(false)
  })

  it('escapes a full-width formula in a zone name: "\uFF1D1+1" (review 4 minor 3)', () => {
    const data = structuredClone(standin)
    data.zones.zones[0]!.name = '\uFF1D1+1'
    data.outcomes.rows[0]!.category = '\uFF20cmd'
    const rows = body(snapshotCsv(data))
    expect(rows.some((r) => r.includes('\uFF1D1+1'))).toBe(false)
    expect(rows.some((r) => r.includes("'\uFF1D1+1"))).toBe(true)
    expect(rows.some((r) => r.includes("'\uFF20cmd"))).toBe(true)
  })

  it('writes "Hidden on this view" for a screen or a zone column that the guard hides', () => {
    const rows = body(snapshotCsv(standin, { screens: new Set(['S3']), zoneColumns: new Set(['handed_over']) }))
    expect(rows.filter((r) => r[0] === 'Outcomes by item type')).toEqual([['Outcomes by item type', '', '', 'Hidden on this view']])
    for (const zone of standin.zones.zones) {
      expect(find(rows, 'Zones', zone.name, 'Handed over')).toBe('Hidden on this view')
      expect(find(rows, 'Zones', zone.name, 'Listed')).toBe(cellText(zone.measures.listed))
    }
    const all = body(snapshotCsv(standin, { screens: new Set(['S2', 'S3', 'S4']), zoneColumns: new Set() }))
    expect(all.filter((r) => r[0] === 'Counts this week')).toEqual([['Counts this week', '', '', 'Hidden on this view']])
  })

  it('has no council-supplied figure: the export is TruCycle data only', () => {
    const data = withCouncilFiles()
    const text = snapshotCsv(data)
    expect(text).not.toContain('2310')
    expect(text).not.toContain('bookings')
  })

  it('names the file after the snapshot', () => {
    expect(snapshotFileName(standin)).toBe(`trucycle-council-snapshot_${standin.manifest.snapshot_id}.csv`)
  })
})

describe('KQ-03 gap 5: the content picker of S10', () => {
  const sectionsOf = (text: string) => new Set(body(text).slice(1).map((row) => row[0]))
  const about = 'About this file'

  it('has four choices: all tables, the counts, the outcomes by item type, the zones', () => {
    expect(EXPORT_CONTENTS.map((c) => [c.value, c.label])).toEqual([
      ['all', 'All tables'],
      ['counts', 'Counts'],
      ['outcomes', 'Outcomes by item type'],
      ['zones', 'Zones'],
    ])
  })

  it('writes the About rows and the sections of the chosen table only', () => {
    expect(sectionsOf(snapshotCsv(standin, undefined, 'all'))).toEqual(
      new Set([about, 'Counts this week', 'Counts the week before', 'Outcomes by item type', 'Zones']),
    )
    expect(sectionsOf(snapshotCsv(standin, undefined, 'counts'))).toEqual(new Set([about, 'Counts this week', 'Counts the week before']))
    expect(sectionsOf(snapshotCsv(standin, undefined, 'outcomes'))).toEqual(new Set([about, 'Outcomes by item type']))
    expect(sectionsOf(snapshotCsv(standin, undefined, 'zones'))).toEqual(new Set([about, 'Zones']))
  })

  it('is the same file as before when all tables are chosen', () => {
    expect(snapshotCsv(standin)).toBe(snapshotCsv(standin, undefined, 'all'))
  })

  it('keeps the rows of a table exactly as in the full file: no new row, no new total', () => {
    const full = body(snapshotCsv(standin))
    for (const content of ['counts', 'outcomes', 'zones'] as const) {
      const part = body(snapshotCsv(standin, undefined, content)).slice(1)
      for (const row of part) expect(full).toContainEqual(row)
    }
  })

  it('keeps a hidden column hidden in a file of one table', () => {
    const guard = { screens: new Set<never>(), zoneColumns: new Set(['listed'] as const) }
    const rows = body(snapshotCsv(standin, guard, 'zones')).filter((r) => r[0] === 'Zones' && r[2] === 'Listed')
    expect(rows.length).toBe(standin.zones.zones.length + 1)
    for (const row of rows) expect(row[3]).toBe(HIDDEN)
  })

  it('names the file by its snapshot and, for one table, by the table', () => {
    expect(snapshotFileName(standin)).toBe('trucycle-council-snapshot_2026-11-30-r1.csv')
    expect(snapshotFileName(standin, 'all')).toBe('trucycle-council-snapshot_2026-11-30-r1.csv')
    expect(snapshotFileName(standin, 'zones')).toBe('trucycle-council-snapshot_2026-11-30-r1_zones.csv')
    expect(snapshotFileName(standin, 'outcomes')).toBe('trucycle-council-snapshot_2026-11-30-r1_outcomes.csv')
  })

  it('reads a content value from the address only when it is one of the choices', () => {
    expect(exportContent('zones')).toBe('zones')
    expect(exportContent('counts')).toBe('counts')
    expect(exportContent(null)).toBe('all')
    expect(exportContent('operations')).toBe('all')
    expect(exportContent('ZONES')).toBe('all')
  })
})
