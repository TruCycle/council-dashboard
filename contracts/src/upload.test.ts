import { readFileSync } from 'node:fs'
import { uploadFixtures } from '@council/fixtures/uploads'
import { describe, expect, it } from 'vitest'
import * as contract from './index'
import { UPLOAD_DATASETS, UPLOAD_MAX_BYTES, UPLOAD_TEMPLATES } from './index'
import { UPLOAD_MAX_ROWS, isSpreadsheetFormulaCell, validateUpload, type UploadCheck } from './upload'

const BULKY = UPLOAD_TEMPLATES.bulky_waste_collections.join(',')
const TONNES = UPLOAD_TEMPLATES.reuse_shop_tonnage.join(',')

function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function check(text: string, dataset: (typeof UPLOAD_DATASETS)[number] = 'bulky_waste_collections', contentType = 'text/csv'): UploadCheck {
  return validateUpload({ dataset, contentType, bytes: bytes(text) })
}

function errorsOf(result: UploadCheck) {
  if (result.ok) throw new Error('expected errors')
  return result.errors
}

describe('validateUpload: good files', () => {
  it('is exported by the contract', () => {
    expect(contract.validateUpload).toBe(validateUpload)
    expect(contract.UPLOAD_MAX_ROWS).toBe(5000)
  })

  it('accepts the synthetic valid file of each template', () => {
    for (const dataset of UPLOAD_DATASETS) {
      const result = check(uploadFixtures.valid[dataset], dataset)
      expect(result, dataset).toMatchObject({ ok: true })
    }
  })

  it('returns the data rows and their count', () => {
    const result = check(`${BULKY}\r\n2026-11-01,2026-11-30,a-w01,12,30\r\n2026-11-01,2026-11-30,"a-w02",0,0\r\n`)
    expect(result).toEqual({
      ok: true,
      rowCount: 2,
      rows: [
        ['2026-11-01', '2026-11-30', 'a-w01', '12', '30'],
        ['2026-11-01', '2026-11-30', 'a-w02', '0', '0'],
      ],
    })
  })

  it('accepts a file with no final line break, a UTF-8 byte order mark and charset=utf-8', () => {
    const result = validateUpload({
      dataset: 'bulky_waste_collections',
      contentType: 'text/csv; charset=utf-8',
      bytes: bytes(`\uFEFF${BULKY}\n2026-11-01,2026-11-30,a-w01,12,30`),
    })
    expect(result).toMatchObject({ ok: true, rowCount: 1 })
  })

  it('accepts decimal tonnes and a quoted site name with a comma', () => {
    expect(check(`${TONNES}\n2026-11-01,2026-11-30,"Shop, north",11.25,0\n`, 'reuse_shop_tonnage')).toMatchObject({ ok: true })
  })

  it('accepts the largest number of rows', () => {
    const line = '2026-11-01,2026-11-30,a-w01,1,1\n'
    expect(check(BULKY + '\n' + line.repeat(UPLOAD_MAX_ROWS))).toMatchObject({ ok: true, rowCount: UPLOAD_MAX_ROWS })
  })
})

describe('validateUpload: refused files', () => {
  it('refuses a formula cell, with the row number and the column in a plain message', () => {
    const errors = errorsOf(check(uploadFixtures.formulaCell.csv, uploadFixtures.formulaCell.dataset))
    expect(errors).toEqual([
      {
        row: 4,
        message: 'Row 4, column collections: the cell starts like a spreadsheet formula (=, +, - or @). Type the value only.',
      },
    ])
  })

  it('refuses a cell that starts with a tab (a formula trigger)', () => {
    const errors = errorsOf(check(uploadFixtures.tabCell.csv, uploadFixtures.tabCell.dataset))
    expect(errors.map((e) => e.row)).toEqual([3])
    expect(errors[0]?.message).toMatch(/^Row 3, column tonnes_received: .*formula/)
  })

  it('refuses the wrong template, on row 1, and names the expected header', () => {
    const errors = errorsOf(check(uploadFixtures.wrongHeader.csv, uploadFixtures.wrongHeader.dataset))
    expect(errors).toEqual([
      {
        row: 1,
        message:
          'Row 1: the header row is not the template for fly-tipping clearance. Use the template: period_start,period_end,zone_code,incidents_reported,incidents_cleared',
      },
    ])
  })

  it('refuses the template of another dataset', () => {
    expect(errorsOf(check(uploadFixtures.valid.reuse_shop_tonnage, 'bulky_waste_collections'))[0]?.row).toBe(1)
  })

  it('refuses a header row in another order or letter case', () => {
    const [a, b, ...rest] = UPLOAD_TEMPLATES.bulky_waste_collections
    expect(errorsOf(check(`${[b, a, ...rest].join(',')}\n2026-11-01,2026-11-30,a-w01,1,1\n`))[0]?.row).toBe(1)
    expect(errorsOf(check(`${BULKY.toUpperCase()}\n2026-11-01,2026-11-30,a-w01,1,1\n`))[0]?.row).toBe(1)
  })

  it('refuses a content type other than text/csv, and a charset other than UTF-8', () => {
    for (const type of ['application/vnd.ms-excel', 'text/plain', '', 'text/csv; charset=latin1']) {
      const errors = errorsOf(check(uploadFixtures.valid.bulky_waste_collections, 'bulky_waste_collections', type))
      expect(errors, type).toEqual([{ row: 0, message: 'The file must be a CSV file (text/csv) in UTF-8.' }])
    }
    expect(errorsOf(validateUpload({ dataset: 'bulky_waste_collections', contentType: null, bytes: bytes(BULKY) }))[0]?.row).toBe(0)
  })

  it('refuses a file over the size limit before it reads it', () => {
    const big = new Uint8Array(UPLOAD_MAX_BYTES + 1).fill(0x31)
    expect(errorsOf(validateUpload({ dataset: 'bulky_waste_collections', contentType: 'text/csv', bytes: big }))).toEqual([
      { row: 0, message: 'The file is larger than 1 MB (1,048,576 bytes).' },
    ])
  })

  it('refuses a file that is not UTF-8', () => {
    const latin1 = new Uint8Array([...bytes(`${BULKY}\n2026-11-01,2026-11-30,`), 0xe9, ...bytes(',1,1\n')])
    expect(errorsOf(validateUpload({ dataset: 'bulky_waste_collections', contentType: 'text/csv', bytes: latin1 }))).toEqual([
      { row: 0, message: 'The file is not UTF-8 text. Save it as "CSV UTF-8".' },
    ])
  })

  it('refuses an empty file and a file with a header row only', () => {
    expect(errorsOf(check(''))[0]).toEqual({ row: 0, message: 'The file is empty.' })
    expect(errorsOf(check(`${BULKY}\n`))).toEqual([{ row: 2, message: 'Row 2: the file has no data rows after the header row.' }])
  })

  it('refuses a row with too few or too many cells, and a blank line', () => {
    const errors = errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,a-w01,1\n\n2026-11-01,2026-11-30,a-w01,1,1,9\n`))
    expect(errors).toEqual([
      { row: 2, message: 'Row 2: the row has 4 cells. The template has 5.' },
      { row: 3, message: 'Row 3: the row has 1 cell. The template has 5.' },
      { row: 4, message: 'Row 4: the row has 6 cells. The template has 5.' },
    ])
  })

  it(`refuses more than ${UPLOAD_MAX_ROWS} data rows`, () => {
    const line = '2026-11-01,2026-11-30,a-w01,1,1\n'
    expect(errorsOf(check(BULKY + '\n' + line.repeat(UPLOAD_MAX_ROWS + 1)))).toEqual([
      { row: UPLOAD_MAX_ROWS + 2, message: `Row ${UPLOAD_MAX_ROWS + 2}: the file has more than ${UPLOAD_MAX_ROWS} data rows. Split it into smaller files.` },
    ])
  })

  it('refuses a date that is not an ISO date or not a real day, and a period that ends before it starts', () => {
    const errors = errorsOf(
      check(
        `${BULKY}\n01/11/2026,2026-11-30,a-w01,1,1\n2026-02-30,2026-03-01,a-w01,1,1\n2026-11-30,2026-11-01,a-w01,1,1\n2026-11-01,2026-11-01,a-w01,1,1\n`,
      ),
    )
    expect(errors).toEqual([
      { row: 2, message: 'Row 2, column period_start: the date must be a real day written as YYYY-MM-DD.' },
      { row: 3, message: 'Row 3, column period_start: the date must be a real day written as YYYY-MM-DD.' },
      { row: 4, message: 'Row 4: period_start is after period_end.' },
    ])
  })

  it('refuses a count that is not a whole number of 0 or more', () => {
    const errors = errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,a-w01,1.5,1\n2026-11-01,2026-11-30,a-w01, 3,x\n2026-11-01,2026-11-30,a-w01,,1\n`))
    expect(errors).toEqual([
      { row: 2, message: 'Row 2, column collections: the count must be a whole number of 0 or more.' },
      { row: 3, message: 'Row 3, column collections: the count must be a whole number of 0 or more.' },
      { row: 3, message: 'Row 3, column items_collected: the count must be a whole number of 0 or more.' },
      { row: 4, message: 'Row 4, column collections: the count must be a whole number of 0 or more.' },
    ])
  })

  it('refuses a negative number as a formula cell (a leading minus sign)', () => {
    expect(errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,a-w01,-1,1\n`))[0]?.message).toMatch(/formula/)
  })

  it('refuses tonnes that are not a decimal of 0 or more', () => {
    const errors = errorsOf(check(`${TONNES}\n2026-11-01,2026-11-30,Shop,1e3,.5\n2026-11-01,2026-11-30,Shop,1,2.\n`, 'reuse_shop_tonnage'))
    expect(errors).toEqual([
      { row: 2, message: 'Row 2, column tonnes_received: tonnes must be a number of 0 or more, for example 12.5.' },
      { row: 2, message: 'Row 2, column tonnes_reused: tonnes must be a number of 0 or more, for example 12.5.' },
      { row: 3, message: 'Row 3, column tonnes_reused: tonnes must be a number of 0 or more, for example 12.5.' },
    ])
  })

  it('refuses an empty zone code or site name', () => {
    expect(errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,,1,1\n`))).toEqual([
      { row: 2, message: 'Row 2, column zone_code: the cell is empty.' },
    ])
  })

  it('refuses a broken quote, with the row number', () => {
    expect(errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,a"w01,1,1\n`))).toEqual([
      { row: 2, message: 'Row 2: a quote mark is inside a cell that does not start with a quote mark.' },
    ])
    expect(errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,"a-w01,1,1\n`))).toEqual([
      { row: 2, message: 'Row 2: a quoted cell has no closing quote mark.' },
    ])
    expect(errorsOf(check(`${BULKY}\n2026-11-01,2026-11-30,"a"x,1,1\n`))[0]?.row).toBe(2)
    expect(errorsOf(check(`${BULKY}\r2026-11-01,2026-11-30,a,1,1\n`))[0]).toEqual({
      row: 1,
      message: 'Row 1: a line ends with a carriage return only. Save the file as CSV.',
    })
  })

  it('stops after 50 row errors and says so', () => {
    const line = '2026-11-01,2026-11-30,a-w01,x,1\n'
    const errors = errorsOf(check(BULKY + '\n' + line.repeat(80)))
    expect(errors.length).toBe(51)
    expect(errors.at(-1)).toEqual({ row: 0, message: 'More errors are not shown. Correct these first.' })
  })
})

describe('templates', () => {
  it('has one header-only CSV file for each dataset, equal to UPLOAD_TEMPLATES', () => {
    for (const dataset of UPLOAD_DATASETS) {
      const text = readFileSync(new URL(`../templates/${dataset}.csv`, import.meta.url), 'utf8')
      expect(text, dataset).toBe(`${UPLOAD_TEMPLATES[dataset].join(',')}\r\n`)
      // The template itself has no data rows, so it is not a valid upload.
      expect(errorsOf(check(text, dataset))[0]?.row).toBe(2)
    }
  })
})

describe('isSpreadsheetFormulaCell (review 4 minor 3)', () => {
  it('is exported by the contract', () => {
    expect(contract.isSpreadsheetFormulaCell).toBe(isSpreadsheetFormulaCell)
  })

  it('finds the ASCII, full-width and small formula signs, after any leading space', () => {
    for (const text of [
      '=1', '+1', '-1', '@x', '  =1',
      '\uFF1D1+1', '\uFF0B1', '\uFF0D1', '\uFF20x', '\uFE661', '\uFE621', '\uFE631', '\uFE6Bx', '\u22121',
      '\u3000\uFF1D1', '\u00A0=1',
    ]) {
      expect(isSpreadsheetFormulaCell(text), JSON.stringify(text)).toBe(true)
    }
  })

  it('finds a tab, CR or LF at the start, also after spaces', () => {
    for (const text of ['\t1', '\r=1', '\n1', ' \t1', '  \r1', ' \nx']) expect(isSpreadsheetFormulaCell(text), JSON.stringify(text)).toBe(true)
  })

  it('accepts plain values', () => {
    for (const text of ['12', 'a-w01', '', 'a=b', 'Reuse shop one', '12.5', 'At least 5']) expect(isSpreadsheetFormulaCell(text)).toBe(false)
  })

  it('validateUpload refuses a full-width formula cell', () => {
    for (const cell of ['\uFF1D1+1', '\uFF20SUM(A1)', '\uFF0B1', '\uFF0D1']) {
      const errors = errorsOf(check(`${BULKY}\n2026-11-30,2026-12-06,${cell},1,2\n`))
      expect(errors[0]?.message, cell).toMatch(/formula/)
    }
  })
})

describe('validateUpload: control and bidi characters (review 4 minor 6)', () => {
  const FLY = UPLOAD_TEMPLATES.flytipping_clearance.join(',')

  it('refuses a C0 or C1 control character or DEL inside any cell', () => {
    for (const ch of ['\u0000', '\u0001', '\u0007', '\u001B', '\u007F', '\u0085', '\u009F']) {
      const errors = errorsOf(check(`${TONNES}\n2026-11-01,2026-11-30,"Shop${ch}one",1,2\n`, 'reuse_shop_tonnage'))
      expect(errors[0]?.message, JSON.stringify(ch)).toMatch(/Row 2, column site: .*control character/)
    }
  })

  it('refuses a line break or tab inside a quoted cell', () => {
    expect(errorsOf(check(`${TONNES}\n2026-11-01,2026-11-30,"Shop\none",1,2\n`, 'reuse_shop_tonnage'))[0]?.message).toMatch(/control character/)
    expect(errorsOf(check(`${TONNES}\n2026-11-01,2026-11-30,"Shop\tone",1,2\n`, 'reuse_shop_tonnage'))[0]?.message).toMatch(/control character/)
  })

  it('refuses each Unicode bidi control', () => {
    for (const ch of ['‪', '‫', '‬', '‭', '‮', '⁦', '⁧', '⁨', '⁩', '‎', '‏', '؜']) {
      const errors = errorsOf(check(`${TONNES}\n2026-11-01,2026-11-30,Shop ${ch}one,1,2\n`, 'reuse_shop_tonnage'))
      expect(errors[0]?.message, JSON.stringify(ch)).toMatch(/Row 2, column site: .*direction/)
    }
  })

  it('refuses a bidi control in a zone code and in a number cell too', () => {
    expect(errorsOf(check(`${FLY}\n2026-11-30,2026-12-06,a-w01‮,1,2\n`, 'flytipping_clearance'))[0]?.message).toMatch(/column zone_code/)
    expect(errorsOf(check(`${FLY}\n2026-11-30,2026-12-06,a-w01,1‏,2\n`, 'flytipping_clearance')).some((e) => /column incidents_reported/.test(e.message))).toBe(true)
  })

  it('still accepts letters with accents and other plain text', () => {
    expect(check(`${TONNES}\n2026-11-01,2026-11-30,Café shop – north,1,2\n`, 'reuse_shop_tonnage')).toMatchObject({ ok: true })
  })
})

describe('validateUpload: zone codes (review 4 minor 6)', () => {
  const zones = ['a-w01', 'a-w02', 'a-w03']
  const run = (zone: string, known?: readonly string[]) =>
    validateUpload({
      dataset: 'bulky_waste_collections',
      contentType: 'text/csv',
      bytes: bytes(`${BULKY}\n2026-11-30,2026-12-06,${zone},1,2\n`),
      ...(known ? { knownZoneCodes: known } : {}),
    })

  it('accepts a zone code of the list', () => {
    expect(run('a-w02', zones)).toMatchObject({ ok: true })
  })

  it('refuses a zone code that is not in the list, with a plain message', () => {
    for (const zone of ['a-w04', 'b-w01', 'a-w1']) {
      expect(errorsOf(run(zone, zones))[0]?.message, zone).toMatch(/Row 2, column zone_code: .*not a ward/)
    }
    for (const zone of ['A-W01', 'a-w01 ']) expect(errorsOf(run(zone, zones))[0]?.message, zone).toMatch(/Row 2, column zone_code/)
  })

  it('refuses every zone code when the list is empty', () => {
    expect(errorsOf(run('a-w01', []))[0]?.message).toMatch(/not a ward/)
  })

  it('without a list, a zone code must still be a safe id (lower case letters, digits, hyphen)', () => {
    expect(run('a-w99')).toMatchObject({ ok: true })
    for (const zone of ['A-W01', 'a w01', 'a_w01', '-a', 'a/w01', 'a.w01', 'x'.repeat(64)]) {
      expect(errorsOf(run(zone))[0]?.message, zone).toMatch(/column zone_code/)
    }
  })

  it('does not apply the list to the site column of reuse_shop_tonnage', () => {
    const result = validateUpload({
      dataset: 'reuse_shop_tonnage',
      contentType: 'text/csv',
      bytes: bytes(`${TONNES}\n2026-11-01,2026-11-30,Reuse shop one,1,2\n`),
      knownZoneCodes: zones,
    })
    expect(result).toMatchObject({ ok: true })
  })
})
