// The Worker applies the file rules of the contract (validateUpload), the same
// rules as the browser: BOM, dates, counts, tonnes, empty text cells, row limit.
import { UPLOAD_MAX_ROWS, UPLOAD_TEMPLATES } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import * as upload from './upload'
import { BULKY_HEADER, GOOD_CSV, tokenFor, uploadHarness as harness, uploadRequest } from './test/helpers'

const REUSE_HEADER = UPLOAD_TEMPLATES.reuse_shop_tonnage.join(',')

async function send(csv: string | Uint8Array, dataset?: string) {
  const h = harness()
  const res = await h.call(uploadRequest(await tokenFor('council-a'), csv, dataset ? { dataset } : {}))
  return { h, res }
}

describe('Worker upload: the contract file rules', () => {
  it('has no row limit of its own: the contract limit applies', () => {
    expect('MAX_UPLOAD_ROWS' in upload).toBe(false)
  })

  it('accepts exactly UPLOAD_MAX_ROWS data rows', async () => {
    const { res } = await send(`${BULKY_HEADER}\n${'2026-11-30,2026-12-06,a-w01,1,2\n'.repeat(UPLOAD_MAX_ROWS)}`)
    expect(res.status).toBe(202)
  })

  it('accepts a file with a UTF-8 byte order mark, and stores the bytes as sent', async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(GOOD_CSV)])
    const { h, res } = await send(bytes)
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts[0]!.bytes).toEqual(bytes)
  })

  const refused: [string, string, string?][] = [
    ['a date that is not a real day', `${BULKY_HEADER}\n2026-02-30,2026-03-06,a-w01,1,2\n`],
    ['a date in another format', `${BULKY_HEADER}\n30/11/2026,2026-12-06,a-w01,1,2\n`],
    ['period_start after period_end', `${BULKY_HEADER}\n2026-12-07,2026-12-06,a-w01,1,2\n`],
    ['a count with a decimal point', `${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w01,1.5,2\n`],
    ['a count that is text', `${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w01,many,2\n`],
    ['an empty count', `${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w01,,2\n`],
    ['an empty zone', `${BULKY_HEADER}\n2026-11-30,2026-12-06,,1,2\n`],
    ['a zone of spaces only', `${BULKY_HEADER}\n2026-11-30,2026-12-06,   ,1,2\n`],
    ['an empty site', `${REUSE_HEADER}\n2026-11-30,2026-12-06,,1.5,0.5\n`, 'reuse_shop_tonnage'],
    ['tonnes that are text', `${REUSE_HEADER}\n2026-11-30,2026-12-06,s1,lots,0.5\n`, 'reuse_shop_tonnage'],
    ['tonnes with a comma decimal', `${REUSE_HEADER}\n2026-11-30,2026-12-06,s1,"1,5",0.5\n`, 'reuse_shop_tonnage'],
  ]
  for (const [name, csv, dataset] of refused) {
    it(`${name} → 422, nothing stored`, async () => {
      const { h, res } = await send(csv, dataset)
      expect(res.status).toBe(422)
      expect(h.env.UPLOADS.puts).toEqual([])
    })
  }

  it('accepts tonnes with a decimal point', async () => {
    const { res } = await send(`${REUSE_HEADER}\n2026-11-30,2026-12-06,s1,1.5,0.25\n`, 'reuse_shop_tonnage')
    expect(res.status).toBe(202)
  })

  it('a 422 body is short plain text, with no cell contents', async () => {
    const marker = 'zq-marker-7731'
    const { res } = await send(`${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w01,${marker},2\n=HYPERLINK(1),2026-02-31,a-w02,1,2\n`)
    expect(res.status).toBe(422)
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    const body = await res.text()
    expect(body.length).toBeLessThan(40)
    expect(body).not.toContain(marker)
    expect(body).not.toContain('HYPERLINK')
    expect(body).not.toContain('a-w0')
  })
})
