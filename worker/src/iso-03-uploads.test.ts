// ISO-03: uploads are stored under the token council only, and bad files are refused.
// The route is off by default (review 4 SF-1, server flag UPLOADS_ENABLED):
// these tests turn it on with uploadHarness. upload-flag.test.ts tests "off".
import { UPLOAD_DATASETS, UPLOAD_MAX_BYTES, UPLOAD_MAX_ROWS, UPLOAD_TEMPLATES } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { BULKY_HEADER, GOOD_CSV, ORIGIN, req, tokenFor, uploadHarness as harness, uploadRequest } from './test/helpers'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('ISO-03 uploads', () => {
  it('stores a good file in quarantine under the token council, with metadata', async () => {
    const h = harness()
    const res = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))
    expect(res.status).toBe(202)
    expect(res.headers.get('content-type')).toMatch(/^application\/json/)
    const body = (await res.json()) as { upload_id: string; status: string }
    expect(body.status).toBe('in_quarantine')
    expect(body.upload_id).toMatch(UUID)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
    const put = h.env.UPLOADS.puts[0]!
    expect(put.key).toBe(`uploads/council-a/quarantine/${new Date().toISOString().slice(0, 10)}/${body.upload_id}.csv`)
    expect(new TextDecoder().decode(put.bytes)).toBe(GOOD_CSV)
    const meta = (put.options as { customMetadata: Record<string, string> }).customMetadata
    expect(meta.dataset).toBe('bulky_waste_collections')
    expect(meta.role).toBe('officer')
    expect(meta.byte_length).toBe(String(new TextEncoder().encode(GOOD_CSV).byteLength))
    expect(Number.isNaN(Date.parse(meta.uploaded_at!))).toBe(false)
    expect(JSON.stringify(put.options)).not.toContain('council-b')
  })

  it('staff may upload too; the role is recorded', async () => {
    const h = harness()
    const res = await h.call(uploadRequest(await tokenFor('council-a', 'staff'), GOOD_CSV))
    expect(res.status).toBe(202)
    const meta = (h.env.UPLOADS.puts[0]!.options as { customMetadata: Record<string, string> }).customMetadata
    expect(meta.role).toBe('staff')
  })

  it('accepts every dataset with its own template', async () => {
    for (const dataset of UPLOAD_DATASETS) {
      const h = harness()
      const csv = `${UPLOAD_TEMPLATES[dataset].join(',')}\n2026-11-30,2026-12-06,a-w01,1,2\n`
      const res = await h.call(uploadRequest(await tokenFor('council-a'), csv, { dataset }))
      expect(res.status, dataset).toBe(202)
    }
  })

  it('a council named in the form, path, query, header or file is ignored', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    // The file names council-b in a text cell (the site column: a zone code
    // must be a ward of the token council, see upload-flag.test.ts).
    const csv = `${UPLOAD_TEMPLATES.reuse_shop_tonnage.join(',')}\r\n2026-11-30,2026-12-06,council-b,12,30\r\n`
    const res = await h.call(
      uploadRequest(token, csv, {
        path: '/upload/reuse_shop_tonnage?council_id=council-b',
        headers: { 'X-Council': 'council-b', 'X-Council-Id': 'council-b' },
      }),
    )
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts.map((p) => p.key.split('/').slice(0, 3).join('/'))).toEqual(['uploads/council-a/quarantine'])
    // The path cannot carry a council: extra segments are not a route.
    const res2 = await h.call(uploadRequest(token, GOOD_CSV, { path: '/upload/council-b/bulky_waste_collections' }))
    expect(res2.status).toBe(404)
    const res3 = await h.call(uploadRequest(token, GOOD_CSV, { path: '/upload/bulky_waste_collections/council-b' }))
    expect(res3.status).toBe(404)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
  })

  it('a council-b token stores under council-b (the token decides)', async () => {
    const h = harness()
    // b-w01 is a ward of council-b (a zone code must be a ward of the token council).
    await h.call(uploadRequest(await tokenFor('council-b'), GOOD_CSV.replace('a-w01', 'b-w01').replace('a-w02', 'b-w02')))
    expect(h.env.UPLOADS.puts[0]!.key.startsWith('uploads/council-b/quarantine/')).toBe(true)
  })

  const refusals: [string, (token: string) => Request, number][] = [
    ['missing Content-Length', (t) => {
      const r = uploadRequest(t, GOOD_CSV)
      const headers = new Headers(r.headers)
      headers.delete('content-length')
      return new Request(r.url, { method: 'POST', headers, body: GOOD_CSV })
    }, 411],
    ['Content-Length not a number', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-length': '12abc' } }), 400],
    ['Content-Length over the limit', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-length': String(UPLOAD_MAX_BYTES + 1) } }), 413],
    ['body over the limit with an honest length', (t) => uploadRequest(t, `${BULKY_HEADER}\n${'x'.repeat(UPLOAD_MAX_BYTES)}\n`), 413],
    ['body over the limit with a lying small length', (t) =>
      uploadRequest(t, `${BULKY_HEADER}\n${'x'.repeat(UPLOAD_MAX_BYTES + 10)}\n`, { headers: { 'content-length': '100' } }), 413],
    ['body longer than its stated length (under the limit)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-length': '20' } }), 400],
    ['body shorter than its stated length', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-length': '5000' } }), 400],
    ['wrong content type (JSON)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-type': 'application/json' } }), 415],
    ['wrong content type (multipart)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-type': 'multipart/form-data; boundary=x' } }), 415],
    ['wrong content type (text/plain)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-type': 'text/plain' } }), 415],
    ['csv with a non UTF-8 charset', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'content-type': 'text/csv; charset=latin1' } }), 415],
    ['no content type', (t) => {
      const r = uploadRequest(t, GOOD_CSV)
      const headers = new Headers(r.headers)
      headers.delete('content-type')
      return new Request(r.url, { method: 'POST', headers, body: new TextEncoder().encode(GOOD_CSV) })
    }, 415],
    ['not UTF-8', (t) => uploadRequest(t, new Uint8Array([...new TextEncoder().encode(`${BULKY_HEADER}\n`), 0xff, 0xfe, 0x41, 10])), 400],
    ['broken CSV quoting', (t) => uploadRequest(t, `${BULKY_HEADER}\n"2026-11-30,2026-12-06,a-w01,1,2\n`), 400],
    ['empty file', (t) => uploadRequest(t, ''), 422],
    ['header only', (t) => uploadRequest(t, `${BULKY_HEADER}\r\n`), 422],
    ['wrong header row', (t) => uploadRequest(t, 'period_start,period_end,zone,collections,items_collected\n2026-11-30,2026-12-06,a-w01,1,2\n'), 422],
    ['header of another dataset', (t) => uploadRequest(t, `${UPLOAD_TEMPLATES.flytipping_clearance.join(',')}\n1,2,3,4,5\n`), 422],
    ['header with an extra column', (t) => uploadRequest(t, `${BULKY_HEADER},council_id\n1,2,3,4,5,council-b\n`), 422],
    ['header with different case', (t) => uploadRequest(t, `${BULKY_HEADER.toUpperCase()}\n1,2,3,4,5\n`), 422],
    ['row with a missing cell', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w01,1\n`), 422],
    ['formula =', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,=HYPERLINK(1),1,2\n`), 422],
    ['formula +', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,+1+1,1,2\n`), 422],
    ['formula -', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,-1+1,1,2\n`), 422],
    ['formula @', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,@SUM(A1),1,2\n`), 422],
    ['formula after spaces', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,  =1,1,2\n`), 422],
    ['leading tab', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,\tx,1,2\n`), 422],
    ['formula inside quotes', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,"=1+1",1,2\n`), 422],
    ['formula inside quotes with a comma', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,"=SUM(1,2)",1,2\n`), 422],
    ['leading CR inside quotes', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,"\r=1",1,2\n`), 422],
    ['leading tab inside quotes', (t) => uploadRequest(t, `${BULKY_HEADER}\n2026-11-30,2026-12-06,"\t=1",1,2\n`), 422],
    ['too many rows', (t) => uploadRequest(t, `${BULKY_HEADER}\n${'2026-11-30,2026-12-06,a-w01,1,2\n'.repeat(UPLOAD_MAX_ROWS + 1)}`), 422],
    ['cross-site (Sec-Fetch-Site)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'sec-fetch-site': 'cross-site' } }), 403],
    ['same-site but not same-origin', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'sec-fetch-site': 'same-site' } }), 403],
    ['navigation with no origin (Sec-Fetch-Site none)', (t) => uploadRequest(t, GOOD_CSV, { headers: { 'sec-fetch-site': 'none' } }), 403],
    ['foreign Origin', (t) => uploadRequest(t, GOOD_CSV, { headers: { origin: 'https://evil.example.test' } }), 403],
    ['foreign Origin and no Sec-Fetch-Site', (t) => {
      const r = uploadRequest(t, GOOD_CSV, { headers: { origin: 'https://evil.example.test' } })
      const headers = new Headers(r.headers)
      headers.delete('sec-fetch-site')
      return new Request(r.url, { method: 'POST', headers, body: GOOD_CSV })
    }, 403],
    ['Origin null', (t) => uploadRequest(t, GOOD_CSV, { headers: { origin: 'null' } }), 403],
    ['no Origin and no Sec-Fetch-Site', (t) => {
      const r = uploadRequest(t, GOOD_CSV)
      const headers = new Headers(r.headers)
      headers.delete('sec-fetch-site')
      headers.delete('origin')
      return new Request(r.url, { method: 'POST', headers, body: GOOD_CSV })
    }, 403],
    ['unknown dataset', (t) => uploadRequest(t, GOOD_CSV, { dataset: 'resident_list' }), 404],
    ['dataset with traversal', (t) => uploadRequest(t, GOOD_CSV, { path: '/upload/..%2fbulky_waste_collections' }), 404],
    ['dataset upper case', (t) => uploadRequest(t, GOOD_CSV, { dataset: 'BULKY_WASTE_COLLECTIONS' }), 404],
    ['upload root', (t) => uploadRequest(t, GOOD_CSV, { path: '/upload/' }), 404],
  ]

  for (const [name, make, status] of refusals) {
    it(`${name} → ${status}, nothing stored`, async () => {
      const h = harness()
      const res = await h.call(make(await tokenFor('council-a')))
      expect(res.status).toBe(status)
      expect(h.env.UPLOADS.puts).toEqual([])
      expect(await res.text()).not.toMatch(/council|uploads\//)
    })
  }

  it('an equal Origin without Sec-Fetch-Site is refused (review 4 SF-1: Origin alone is not enough)', async () => {
    const h = harness()
    const r = uploadRequest(await tokenFor('council-a'), GOOD_CSV)
    const headers = new Headers(r.headers)
    headers.delete('sec-fetch-site')
    headers.set('origin', ORIGIN)
    const res = await h.call(new Request(r.url, { method: 'POST', headers, body: GOOD_CSV }))
    expect(res.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  it('a refused upload without a token is 401 and nothing is stored', async () => {
    const h = harness()
    const r = uploadRequest('x', GOOD_CSV)
    const headers = new Headers(r.headers)
    headers.delete('cf-access-jwt-assertion')
    const res = await h.call(new Request(r.url, { method: 'POST', headers, body: GOOD_CSV }))
    expect(res.status).toBe(401)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  for (const method of ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    it(`${method} on the upload path → 405`, async () => {
      const h = harness()
      const res = await h.call(req('/upload/bulky_waste_collections', { method, token: await tokenFor('council-a') }))
      expect(res.status).toBe(405)
      expect(res.headers.get('allow')).toBe('POST')
      expect(h.env.UPLOADS.puts).toEqual([])
    })
  }

  it('POST anywhere else is 405 (no other write route)', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    for (const path of ['/data/index.json', '/upload', '/uploads/council-a/quarantine/x.csv', '/items/1/claim', '/']) {
      const res = await h.call(uploadRequest(token, GOOD_CSV, { path }))
      expect([404, 405], path).toContain(res.status)
    }
    expect(h.env.UPLOADS.puts).toEqual([])
  })
})
