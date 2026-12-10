/**
 * The check of a council upload file. One rule set for the browser (before it
 * sends a file) and for the Worker (when it receives one).
 *
 * The check reads bytes and returns either the data rows or a list of errors.
 * Each error has a row number and a plain message. Row 1 is the header row.
 * Row 0 means the whole file (type, size, text encoding).
 *
 * The CSV rules are those of RFC 4180: a comma between cells, CRLF or LF at
 * the end of a row, a quoted cell may hold commas, line breaks and quote marks
 * written twice. A UTF-8 byte order mark at the start is skipped.
 *
 * This file uses no network, no file system and no Node or DOM API other than
 * TextDecoder, so both runtimes can use it.
 */
import { FORMULA_PREFIXES, UPLOAD_MAX_BYTES, UPLOAD_TEMPLATES, type UploadDataset } from './index'

/** The largest number of data rows (the header row is not counted). */
export const UPLOAD_MAX_ROWS = 5000

/** After this number of row errors the check stops. */
export const UPLOAD_MAX_ERRORS = 50

/** The name of each dataset, for people. */
export const UPLOAD_DATASET_LABELS: Record<UploadDataset, string> = {
  bulky_waste_collections: 'Bulky waste collections',
  flytipping_clearance: 'Fly-tipping clearance',
  reuse_shop_tonnage: 'Reuse shop tonnage',
}

/** What each column of a template holds. */
export type UploadColumnKind = 'date' | 'count' | 'tonnes' | 'text'

export const UPLOAD_COLUMN_KINDS: Record<string, UploadColumnKind> = {
  period_start: 'date',
  period_end: 'date',
  zone_code: 'text',
  site: 'text',
  collections: 'count',
  items_collected: 'count',
  incidents_reported: 'count',
  incidents_cleared: 'count',
  tonnes_received: 'tonnes',
  tonnes_reused: 'tonnes',
}

export interface UploadRowError {
  /** 1 is the header row. 0 is the whole file. */
  row: number
  message: string
}

export type UploadCheck =
  | { ok: true; rowCount: number; rows: string[][] }
  | { ok: false; errors: UploadRowError[] }

export interface UploadInput {
  dataset: UploadDataset
  /** The Content-Type of the request, or the type that the browser will send. */
  contentType: string | null
  bytes: Uint8Array
  /**
   * The ward codes of the council (the published boundary). When given, a
   * `zone_code` cell must be one of them. Without it, a zone code must only be
   * a safe id. The Worker gives it; the browser does not know the list.
   */
  knownZoneCodes?: readonly string[]
}

/** `text/csv`, with no charset or a UTF-8 charset. The same rule as the Worker. */
export function isCsvContentType(value: string | null): boolean {
  if (!value) return false
  const [type = '', ...params] = value.split(';')
  if (type.trim().toLowerCase() !== 'text/csv') return false
  for (const param of params) {
    const [name = '', raw = ''] = param.split('=')
    if (name.trim().toLowerCase() !== 'charset') continue
    const charset = raw.trim().replace(/^"|"$/g, '').toLowerCase()
    if (charset !== 'utf-8' && charset !== 'utf8') return false
  }
  return true
}

/**
 * Signs that a spreadsheet may read as the start of a formula, besides the
 * ASCII FORMULA_PREFIXES of the contract: the full-width forms (＝ ＋ － ＠),
 * the small forms (﹦ ﹢ ﹣ ﹫) and the minus sign (−). Some spreadsheet
 * programs and input methods turn these into = + - @.
 */
export const FORMULA_LOOKALIKE_PREFIXES = ['\uFF1D', '\uFF0B', '\uFF0D', '\uFF20', '\uFE66', '\uFE62', '\uFE63', '\uFE6B', '\u2212'] as const

// Made at the first call: index.ts and this file import each other, so
// FORMULA_PREFIXES is not set yet when this file is first run.
let formulaSigns: ReadonlySet<string> | null = null

/**
 * True when a spreadsheet could run the text as a formula. This is the
 * stricter check of the contract (isFormulaCell finds only the ASCII signs
 * and a tab or CR as the very first character):
 * - a tab, CR or LF in the leading white space, and
 * - a formula sign (ASCII, full-width or small form) as the first character
 *   after the leading white space (any Unicode space, also U+3000).
 */
export function isSpreadsheetFormulaCell(text: string): boolean {
  const lead = /^\s*/.exec(text)?.[0] ?? ''
  if (/[\t\r\n]/.test(lead)) return true
  formulaSigns ??= new Set<string>([...FORMULA_PREFIXES, ...FORMULA_LOOKALIKE_PREFIXES])
  return formulaSigns.has(text.charAt(lead.length))
}

/** C0 controls, DEL and C1 controls. No cell may hold one (also no tab or line break). */
// eslint-disable-next-line no-control-regex -- the rule is to find control characters
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F-\u009F]/
/** Unicode direction controls: embeddings, overrides, isolates and marks (LRM, RLM, ALM). */
const BIDI_CONTROL = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/
/** A zone code has the form of a contract safe id (SAFE_ID in index.ts). */
const ZONE_CODE = /^[a-z0-9][a-z0-9-]{0,62}$/

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const COUNT = /^\d+$/
const TONNES = /^\d+(\.\d+)?$/

/** True when the text is YYYY-MM-DD and a real calendar day. */
export function isIsoDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false
  const time = Date.parse(`${text}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text
}

class ParseError extends Error {
  constructor(
    readonly row: number,
    message: string,
  ) {
    super(message)
  }
}

/**
 * Splits CSV text into rows of cells. Stops with a ParseError on a broken
 * quote, a bare carriage return, or more than `maxRows` rows.
 */
function parseRows(text: string, maxRows: number): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let open = false
  const here = () => rows.length + 1

  const endRow = () => {
    row.push(field)
    rows.push(row)
    if (rows.length > maxRows) {
      throw new ParseError(rows.length, `the file has more than ${maxRows - 1} data rows. Split it into smaller files.`)
    }
    row = []
    field = ''
    state = 'start'
    open = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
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
    open = true
    if (ch === ',') {
      row.push(field)
      field = ''
      state = 'start'
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r') {
        if (text[i + 1] !== '\n') throw new ParseError(here(), 'a line ends with a carriage return only. Save the file as CSV.')
        i++
      }
      endRow()
    } else if (state === 'closed') {
      throw new ParseError(here(), 'there is text after the closing quote mark of a cell.')
    } else if (ch === '"') {
      if (state === 'plain') throw new ParseError(here(), 'a quote mark is inside a cell that does not start with a quote mark.')
      state = 'quoted'
    } else {
      field += ch
      state = 'plain'
    }
  }
  if (state === 'quoted') throw new ParseError(here(), 'a quoted cell has no closing quote mark.')
  if (open) endRow()
  return rows
}

function fileError(message: string): UploadCheck {
  return { ok: false, errors: [{ row: 0, message }] }
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** The errors of one data row. `row` is its row number in the file. */
function rowErrors(
  template: readonly string[],
  cells: readonly string[],
  row: number,
  knownZones: ReadonlySet<string> | null,
): UploadRowError[] {
  if (cells.length !== template.length) {
    return [{ row, message: `Row ${row}: the row has ${plural(cells.length, 'cell')}. The template has ${template.length}.` }]
  }
  const errors: UploadRowError[] = []
  const at = (column: string, message: string) => errors.push({ row, message: `Row ${row}, column ${column}: ${message}` })
  template.forEach((column, i) => {
    const text = cells[i] ?? ''
    if (isSpreadsheetFormulaCell(text)) {
      at(column, 'the cell starts like a spreadsheet formula (=, +, - or @). Type the value only.')
      return
    }
    if (CONTROL_CHARACTER.test(text)) {
      at(column, 'the cell holds a control character (for example a tab or a line break). Type the value only.')
      return
    }
    if (BIDI_CONTROL.test(text)) {
      at(column, 'the cell holds a hidden text direction mark. Type the value only.')
      return
    }
    const kind = UPLOAD_COLUMN_KINDS[column] ?? 'text'
    if (kind === 'date' && !isIsoDate(text)) at(column, 'the date must be a real day written as YYYY-MM-DD.')
    if (kind === 'count' && !(COUNT.test(text) && Number.isSafeInteger(Number(text)))) {
      at(column, 'the count must be a whole number of 0 or more.')
    }
    if (kind === 'tonnes' && !TONNES.test(text)) at(column, 'tonnes must be a number of 0 or more, for example 12.5.')
    if (kind === 'text' && text.trim() === '') at(column, 'the cell is empty.')
    else if (column === 'zone_code') {
      if (!ZONE_CODE.test(text)) at(column, 'a zone code has lower-case letters, digits and hyphens only, for example a-w01.')
      else if (knownZones && !knownZones.has(text)) at(column, 'the zone code is not a ward of your council.')
    }
  })
  const start = cells[template.indexOf('period_start')] ?? ''
  const end = cells[template.indexOf('period_end')] ?? ''
  if (errors.length === 0 && isIsoDate(start) && isIsoDate(end) && start > end) {
    errors.push({ row, message: `Row ${row}: period_start is after period_end.` })
  }
  return errors
}

/**
 * Checks one upload file against the template of its dataset:
 * content type, size, UTF-8, CSV syntax, the exact header row, the number of
 * cells in each row, formula cells, control and text direction characters,
 * the number of rows, dates, counts, tonnes and zone codes (against
 * `knownZoneCodes` when given). Nothing in the file is run or trusted.
 */
export function validateUpload({ dataset, contentType, bytes, knownZoneCodes }: UploadInput): UploadCheck {
  const template = UPLOAD_TEMPLATES[dataset]
  if (!template) return fileError('The dataset is not known.')
  if (!isCsvContentType(contentType)) return fileError('The file must be a CSV file (text/csv) in UTF-8.')
  if (bytes.byteLength > UPLOAD_MAX_BYTES) {
    return fileError(`The file is larger than 1 MB (${UPLOAD_MAX_BYTES.toLocaleString('en-GB')} bytes).`)
  }
  if (bytes.byteLength === 0) return fileError('The file is empty.')

  let text: string
  try {
    // A byte order mark at the start is skipped (ignoreBOM is false).
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return fileError('The file is not UTF-8 text. Save it as "CSV UTF-8".')
  }
  if (text.length === 0) return fileError('The file is empty.')

  let rows: string[][]
  try {
    rows = parseRows(text, UPLOAD_MAX_ROWS + 1)
  } catch (error) {
    if (error instanceof ParseError) {
      return { ok: false, errors: [{ row: error.row, message: `Row ${error.row}: ${error.message}` }] }
    }
    throw error
  }

  const [header, ...data] = rows
  if (!header || header.length !== template.length || header.some((name, i) => name !== template[i])) {
    return {
      ok: false,
      errors: [
        {
          row: 1,
          message: `Row 1: the header row is not the template for ${UPLOAD_DATASET_LABELS[dataset].toLowerCase()}. Use the template: ${template.join(',')}`,
        },
      ],
    }
  }
  if (data.length === 0) return { ok: false, errors: [{ row: 2, message: 'Row 2: the file has no data rows after the header row.' }] }

  const knownZones = knownZoneCodes ? new Set(knownZoneCodes) : null
  const errors: UploadRowError[] = []
  for (let i = 0; i < data.length; i++) {
    errors.push(...rowErrors(template, data[i] ?? [], i + 2, knownZones))
    if (errors.length >= UPLOAD_MAX_ERRORS) {
      errors.length = UPLOAD_MAX_ERRORS
      errors.push({ row: 0, message: 'More errors are not shown. Correct these first.' })
      break
    }
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, rowCount: data.length, rows: data }
}
