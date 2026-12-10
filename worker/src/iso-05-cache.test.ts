// ISO-05: every response has the cache and security headers; no shared cache is used.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UPLOADS_PER_COUNCIL_PER_DAY } from './upload'
import { BULKY_HEADER, GOOD_CSV, SNAPSHOT_ID, expectSecurityHeaders, harness, req, tokenFor, uploadHarness, uploadRequest } from './test/helpers'

type Case = [string, number, () => Promise<Response>]

function cases(): Case[] {
  return [
    ['200 data', 200, async () => harness().call(req(`/data/${SNAPSHOT_ID}/overview.json`, { token: await tokenFor() }))],
    ['200 data HEAD', 200, async () => harness().call(req('/data/index.json', { method: 'HEAD', token: await tokenFor() }))],
    ['200 boundary', 200, async () => harness().call(req(`/data/${SNAPSHOT_ID}/boundary.geojson`, { token: await tokenFor() }))],
    ['200 app', 200, async () => harness().call(req('/', { token: await tokenFor() }))],
    ['202 upload', 202, async () => uploadHarness().call(uploadRequest(await tokenFor(), GOOD_CSV))],
    [
      '304 app (from ASSETS)',
      304,
      async () => {
        const h = harness()
        h.env.ASSETS.fetch = async () =>
          new Response(null, { status: 304, headers: { etag: '"x"', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' } })
        return h.call(req('/', { token: await tokenFor(), headers: { 'if-none-match': '"x"' } }))
      },
    ],
    ['400 upload', 400, async () => uploadHarness().call(uploadRequest(await tokenFor(), `${BULKY_HEADER}\n"x\n`))],
    ['401', 401, async () => harness().call(req('/data/index.json'))],
    ['403', 403, async () => harness().call(req('/data/index.json', { token: await tokenFor('council-z') }))],
    ['404', 404, async () => harness().call(req('/data/unknown', { token: await tokenFor() }))],
    ['405 upload (server flag off: same as an unknown path)', 405, async () => harness().call(uploadRequest(await tokenFor(), GOOD_CSV))],
    [
      '429 upload (daily limit)',
      429,
      async () => {
        const now = Date.now()
        const day = new Date(now).toISOString().slice(0, 10)
        const h = uploadHarness({}, { now: () => now })
        for (let i = 0; i < UPLOADS_PER_COUNCIL_PER_DAY; i++) h.env.UPLOADS.seed(`uploads/council-a/quarantine/${day}/f${i}.csv`, 'x')
        return h.call(uploadRequest(await tokenFor(), GOOD_CSV))
      },
    ],
    ['405', 405, async () => harness().call(req('/data/index.json', { method: 'DELETE', token: await tokenFor() }))],
    ['405 OPTIONS', 405, async () => harness().call(req('/', { method: 'OPTIONS' }))],
    [
      '411',
      411,
      async () => {
        const r = uploadRequest(await tokenFor(), GOOD_CSV)
        const headers = new Headers(r.headers)
        headers.delete('content-length')
        return uploadHarness().call(new Request(r.url, { method: 'POST', headers, body: GOOD_CSV }))
      },
    ],
    ['413', 413, async () => uploadHarness().call(uploadRequest(await tokenFor(), GOOD_CSV, { headers: { 'content-length': '99999999' } }))],
    ['415', 415, async () => uploadHarness().call(uploadRequest(await tokenFor(), GOOD_CSV, { headers: { 'content-type': 'text/html' } }))],
    ['422', 422, async () => uploadHarness().call(uploadRequest(await tokenFor(), 'a,b\n1,2\n'))],
    ['500', 500, async () => harness({ ACCESS_AUD: undefined }).call(req('/', { token: await tokenFor() }))],
    [
      '503',
      503,
      async () =>
        harness({}, {
          fetchJwks: async () => {
            throw new Error('down')
          },
        }).call(req('/', { token: await tokenFor() })),
    ],
  ]
}

describe('ISO-05 cache', () => {
  const cacheSpy = { match: vi.fn(), put: vi.fn(), delete: vi.fn() }
  const cachesSpy = { default: cacheSpy, open: vi.fn(async () => cacheSpy), match: vi.fn(), has: vi.fn(), keys: vi.fn(), delete: vi.fn() }

  beforeEach(() => {
    vi.stubGlobal('caches', cachesSpy)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  for (const [name, status, run] of cases()) {
    it(`${name}: headers are set and no CORS header`, async () => {
      const res = await run()
      expect(res.status).toBe(status)
      expect(expectSecurityHeaders(res)).toEqual([])
      expect(res.headers.get('access-control-allow-origin')).toBeNull()
      expect(res.headers.get('etag')).toBeNull()
    })
  }

  it('the Worker never touches the Cache API', async () => {
    for (const [, , run] of cases()) await run()
    expect(cacheSpy.match).not.toHaveBeenCalled()
    expect(cacheSpy.put).not.toHaveBeenCalled()
    expect(cacheSpy.delete).not.toHaveBeenCalled()
    expect(cachesSpy.open).not.toHaveBeenCalled()
    expect(cachesSpy.match).not.toHaveBeenCalled()
  })

  it('error bodies are short plain text with no detail', async () => {
    for (const [, status, run] of cases()) {
      if (status < 400) continue
      const res = await run()
      expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
      const body = await res.text()
      expect(body.length).toBeLessThan(40)
      expect(body).not.toMatch(/snapshots\/|uploads\/|council|Error|at |\{/)
    }
  })
})
