import { describe, expect, it } from 'vitest'
import { CsvError, parseCsv } from './csv'

describe('CSV parser (RFC 4180)', () => {
  it('reads plain rows with CRLF and LF line ends', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('reads quoted fields with commas, escaped quotes and line breaks', () => {
    expect(parseCsv('"a,1","say ""hi""","two\r\nlines"\r\n')).toEqual([['a,1', 'say "hi"', 'two\r\nlines']])
  })

  it('keeps empty fields', () => {
    expect(parseCsv('a,,c\r\n,,\r\n')).toEqual([
      ['a', '', 'c'],
      ['', '', ''],
    ])
    expect(parseCsv('""')).toEqual([['']])
  })

  it('reads an empty text as no rows', () => {
    expect(parseCsv('')).toEqual([])
  })

  it('keeps a leading tab or space in a field (the formula check sees it)', () => {
    expect(parseCsv('\t=1, =2')).toEqual([['\t=1', ' =2']])
  })

  const broken = [
    ['unterminated quote', 'a,"b\r\n'],
    ['quote inside an unquoted field', 'a,b"c\r\n'],
    ['text after a closing quote', '"a"b,c\r\n'],
    ['bare CR as line end', 'a,b\r1,2\r\n'],
  ]
  for (const [name, text] of broken) {
    it(`refuses ${name}`, () => {
      expect(() => parseCsv(text!)).toThrow(CsvError)
    })
  }

  it('stops when the row limit is passed', () => {
    const text = 'a\r\n'.repeat(11)
    expect(parseCsv(text, 11)).toHaveLength(11)
    expect(() => parseCsv(text, 10)).toThrow(CsvError)
  })
})
