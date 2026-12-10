// Review 4 SF-1: the upload route is off on the server until the owner opens
// it (D-38). When it is on, it needs the Access identity, a same-origin
// browser request (Sec-Fetch-Site and Origin), the council's ward codes, and
// it keeps a daily limit for each council.
import { describe, expect, it } from 'vitest'
import { UPLOADS_PER_COUNCIL_PER_DAY } from './upload'
import {
  BULKY_HEADER,
  GOOD_CSV,
  ORIGIN,
  SNAPSHOT_ID,
  harness,
  req,
  signToken,
  standardClaims,
  tokenFor,
  uploadHarness,
  uploadRequest,
} from './test/helpers'

const REUSE_CSV = 'period_start,period_end,site,tonnes_received,tonnes_reused\n2026-11-01,2026-11-30,Reuse shop one,1.5,1\n'

function withoutHeaders(request: Request, names: string[]): Request {
  const headers = new Headers(request.headers)
  for (const name of names) headers.delete(name)
  return new Request(request.url, { method: request.method, headers, body: request.body, duplex: 'half' } as RequestInit)
}

describe('SF-1: the server upload flag is off by default', () => {
  // The values of the flag that keep uploads off: upload-capability.test.ts.

  // Review 5 m-A: flag off, an /upload path gets the answer of an unknown
  // path (upload-off-parity.test.ts compares every method and token state).
  it('flag off: /upload paths get the unknown-path answers, and the upload store is not touched', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    const cases: [Request, number][] = [
      [uploadRequest(token, GOOD_CSV), 405],
      [uploadRequest(token, GOOD_CSV, { dataset: 'flytipping_clearance' }), 405],
      [uploadRequest(token, GOOD_CSV, { path: '/upload' }), 405],
      [uploadRequest(token, GOOD_CSV, { path: '/UPLOAD/bulky_waste_collections' }), 405],
      [uploadRequest(token, GOOD_CSV, { path: '/upload/unknown' }), 405],
      [withoutHeaders(uploadRequest(token, GOOD_CSV), ['cf-access-jwt-assertion']), 405],
      [req('/upload/bulky_waste_collections', { method: 'PUT', token }), 405],
      [req('/upload/bulky_waste_collections', { method: 'OPTIONS' }), 405],
      [req('/upload/bulky_waste_collections'), 401],
      [req('/upload/bulky_waste_collections', { token }), 200],
    ]
    for (const [request, status] of cases) {
      const res = await h.call(request)
      expect(res.status, `${request.method} ${request.url}`).toBe(status)
    }
    expect(h.env.UPLOADS.puts).toEqual([])
    expect(h.env.UPLOADS.lists).toEqual([])
  })

  it('flag off: a GET with no token gets 401, and the key set is not fetched', async () => {
    const h = harness()
    const res = await h.call(req('/upload/bulky_waste_collections'))
    expect(res.status).toBe(401)
    expect(h.jwksCalls).toEqual([])
  })

  it('the staging config file sets the flag to "false"', async () => {
    const { readFileSync } = await import('node:fs')
    const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')
    expect(toml).toMatch(/^UPLOADS_ENABLED = "false"$/m)
  })
})

describe('SF-1: with the flag on', () => {
  it('an officer upload of good rows is 202, stored under the token council', async () => {
    const h = uploadHarness()
    const res = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
    expect(h.env.UPLOADS.puts[0]!.key).toMatch(/^uploads\/council-a\/quarantine\/\d{4}-\d{2}-\d{2}\//)
  })

  it('cross-council: a council-b header is ignored, and council-b ward codes are refused for a council-a token', async () => {
    const h = uploadHarness()
    const token = await tokenFor('council-a')
    const res = await h.call(uploadRequest(token, GOOD_CSV, { headers: { 'x-council': 'council-b' } }))
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts[0]!.key.startsWith('uploads/council-a/quarantine/')).toBe(true)
    const b = `${BULKY_HEADER}\n2026-11-30,2026-12-06,b-w01,1,2\n`
    const res2 = await h.call(uploadRequest(token, b, { headers: { 'x-council': 'council-b' } }))
    expect(res2.status).toBe(422)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
    // The ward list is read from the token council only.
    expect(h.env.SNAPSHOTS.gets.every((k) => k.startsWith('snapshots/council-a/'))).toBe(true)
  })

  it('a council-b token may use council-b wards only', async () => {
    const h = uploadHarness()
    const token = await tokenFor('council-b')
    expect((await h.call(uploadRequest(token, GOOD_CSV))).status).toBe(422)
    const b = `${BULKY_HEADER}\n2026-11-30,2026-12-06,b-w12,1,2\n`
    expect((await h.call(uploadRequest(token, b))).status).toBe(202)
    expect(h.env.UPLOADS.puts.map((p) => p.key.split('/')[1])).toEqual(['council-b'])
  })

  it('reads the wards from the boundary of the newest snapshot', async () => {
    const h = uploadHarness()
    await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json', `snapshots/council-a/${SNAPSHOT_ID}/boundary.geojson`])
  })

  const unavailable: [string, (h: ReturnType<typeof uploadHarness>) => void][] = [
    ['no index', (h) => h.env.SNAPSHOTS.objects.delete('snapshots/council-a/index.json')],
    ['no boundary', (h) => h.env.SNAPSHOTS.objects.delete(`snapshots/council-a/${SNAPSHOT_ID}/boundary.geojson`)],
    ['index not JSON', (h) => h.env.SNAPSHOTS.seed('snapshots/council-a/index.json', '{')],
    ['index with no snapshot', (h) => h.env.SNAPSHOTS.seed('snapshots/council-a/index.json', '{"snapshots":[]}')],
    ['index with a bad snapshot id', (h) => h.env.SNAPSHOTS.seed('snapshots/council-a/index.json', '{"snapshots":[{"snapshot_id":"../council-b"}]}')],
    ['boundary not JSON', (h) => h.env.SNAPSHOTS.seed(`snapshots/council-a/${SNAPSHOT_ID}/boundary.geojson`, 'x')],
    ['boundary with no ward', (h) => h.env.SNAPSHOTS.seed(`snapshots/council-a/${SNAPSHOT_ID}/boundary.geojson`, '{"features":[]}')],
  ]
  for (const [name, change] of unavailable) {
    it(`ward list not readable (${name}): 503 for a zone dataset, nothing stored`, async () => {
      const h = uploadHarness()
      change(h)
      const res = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))
      expect(res.status).toBe(503)
      expect(await res.text()).toBe('Service unavailable\n')
      expect(h.env.UPLOADS.puts).toEqual([])
    })
  }

  it('the reuse shop dataset has no zone column: it does not need the ward list', async () => {
    const h = uploadHarness()
    h.env.SNAPSHOTS.objects.delete('snapshots/council-a/index.json')
    const res = await h.call(uploadRequest(await tokenFor('council-a'), REUSE_CSV, { dataset: 'reuse_shop_tonnage' }))
    expect(res.status).toBe(202)
  })

  it('Origin only (no Sec-Fetch-Site) is 403, nothing stored', async () => {
    const h = uploadHarness()
    const res = await h.call(withoutHeaders(uploadRequest(await tokenFor('council-a'), GOOD_CSV), ['sec-fetch-site']))
    expect(res.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  it('Sec-Fetch-Site only (no Origin) is 403, nothing stored', async () => {
    const h = uploadHarness()
    const res = await h.call(withoutHeaders(uploadRequest(await tokenFor('council-a'), GOOD_CSV), ['origin']))
    expect(res.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  it('same-origin Sec-Fetch-Site with a foreign Origin is 403', async () => {
    const h = uploadHarness()
    const res = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV, { headers: { origin: 'https://other.example.test' } }))
    expect(res.status).toBe(403)
    const res2 = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV, { headers: { origin: `${ORIGIN}:8443` } }))
    expect(res2.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  const identities: [string, Record<string, unknown>][] = [
    ['no sub claim', { sub: undefined }],
    ['an empty sub claim', { sub: '' }],
    ['a sub claim that is not a string', { sub: 42 }],
    ['a service token (common_name)', { sub: '', common_name: 'svc.example.test' }],
    ['a service token with a sub', { common_name: 'svc.example.test' }],
  ]
  for (const [name, claims] of identities) {
    it(`a verified token with ${name} is 403: uploads need a person's Access identity`, async () => {
      const h = uploadHarness()
      const all = standardClaims(claims)
      for (const [key, value] of Object.entries(claims)) if (value === undefined) delete all[key]
      const res = await h.call(uploadRequest(await signToken(all), GOOD_CSV))
      expect(res.status).toBe(403)
      expect(h.env.UPLOADS.puts).toEqual([])
    })
  }

  it(`keeps a limit of ${UPLOADS_PER_COUNCIL_PER_DAY} uploads for each council for each day (UTC)`, async () => {
    const now = Date.now()
    const h = uploadHarness({}, { now: () => now })
    const token = await tokenFor('council-a')
    for (let i = 0; i < UPLOADS_PER_COUNCIL_PER_DAY; i++) {
      expect((await h.call(uploadRequest(token, GOOD_CSV))).status, `upload ${i + 1}`).toBe(202)
    }
    const over = await h.call(uploadRequest(token, GOOD_CSV))
    expect(over.status).toBe(429)
    expect(await over.text()).toBe('Too many requests\n')
    expect(h.env.UPLOADS.puts).toHaveLength(UPLOADS_PER_COUNCIL_PER_DAY)
    // Staff of the same council share the limit.
    expect((await h.call(uploadRequest(await tokenFor('council-a', 'staff'), GOOD_CSV))).status).toBe(429)
    // Another council has its own limit.
    const b = `${BULKY_HEADER}\n2026-11-30,2026-12-06,b-w01,1,2\n`
    expect((await h.call(uploadRequest(await tokenFor('council-b'), b))).status).toBe(202)
  })

  it('the limit counts only the files of the same day', async () => {
    const now = Date.now()
    const h = uploadHarness({}, { now: () => now })
    const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10)
    for (let i = 0; i < UPLOADS_PER_COUNCIL_PER_DAY + 5; i++) {
      h.env.UPLOADS.seed(`uploads/council-a/quarantine/${yesterday}/old-${i}.csv`, 'x')
    }
    expect((await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))).status).toBe(202)
    const today = new Date(now).toISOString().slice(0, 10)
    expect(h.env.UPLOADS.lists).toEqual([`uploads/council-a/quarantine/${today}/`])
  })

  // Review 5 K09: the list answer may have more pages. The Worker does not
  // count across pages: when the list is truncated, it refuses (fail closed).
  it('a truncated day list is 429 even when the first page is short, and nothing is stored', async () => {
    const h = uploadHarness()
    const lists: { prefix?: string; limit?: number }[] = []
    Object.assign(h.env.UPLOADS, {
      list: async (options: { prefix?: string; limit?: number } = {}) => {
        lists.push(options)
        return { objects: [{ key: `${options.prefix ?? ''}one.csv` }], truncated: true, cursor: 'next-page' }
      },
    })
    const res = await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))
    expect(res.status).toBe(429)
    expect(await res.text()).toBe('Too many requests\n')
    expect(h.env.UPLOADS.puts).toEqual([])
    expect(lists).toHaveLength(1)
  })

  it('a short day list that is not truncated is accepted', async () => {
    const h = uploadHarness()
    Object.assign(h.env.UPLOADS, {
      list: async (options: { prefix?: string } = {}) => ({ objects: [{ key: `${options.prefix ?? ''}one.csv` }], truncated: false }),
    })
    expect((await h.call(uploadRequest(await tokenFor('council-a'), GOOD_CSV))).status).toBe(202)
  })

  it('a refused file (422) does not count toward the limit', async () => {
    const now = Date.now()
    const h = uploadHarness({}, { now: () => now })
    const token = await tokenFor('council-a')
    for (let i = 0; i < UPLOADS_PER_COUNCIL_PER_DAY + 3; i++) {
      expect((await h.call(uploadRequest(token, `${BULKY_HEADER}\n2026-11-30,2026-12-06,a-w99,1,2\n`))).status).toBe(422)
    }
    expect((await h.call(uploadRequest(token, GOOD_CSV))).status).toBe(202)
  })
})
