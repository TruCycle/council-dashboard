// A small RFC 4180 CSV parser for council uploads.
// Fields are separated by commas, records by CRLF or LF. A field may be quoted;
// a quote inside a quoted field is written twice. A bare CR outside quotes,
// a quote inside an unquoted field, text after a closing quote and an open
// quote at the end are errors.

export class CsvError extends Error {}

export function parseCsv(text: string, maxRows: number = Number.POSITIVE_INFINITY): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  // start: at the start of a field; plain: in an unquoted field;
  // quoted: in a quoted field; closed: just after a closing quote.
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let recordOpen = false

  const endRecord = () => {
    row.push(field)
    rows.push(row)
    if (rows.length > maxRows) throw new CsvError('too many rows')
    row = []
    field = ''
    state = 'start'
    recordOpen = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (state === 'quoted') {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          state = 'closed'
        }
      } else {
        field += ch
      }
      continue
    }
    recordOpen = true
    if (ch === ',') {
      row.push(field)
      field = ''
      state = 'start'
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r') {
        if (text[i + 1] !== '\n') throw new CsvError('bare CR')
        i++
      }
      endRecord()
    } else if (state === 'closed') {
      throw new CsvError('text after a closing quote')
    } else if (ch === '"') {
      if (state === 'plain') throw new CsvError('quote in an unquoted field')
      state = 'quoted'
    } else {
      field += ch
      state = 'plain'
    }
  }
  if (state === 'quoted') throw new CsvError('unterminated quote')
  if (recordOpen) endRecord()
  return rows
}
