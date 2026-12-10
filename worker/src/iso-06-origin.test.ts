// ISO-06: the Worker serves stored files as they are. No query, filter or sum.
import { SNAPSHOT_FILES } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { SNAPSHOT_ID, harness, req, tokenFor, uploadHarness } from './test/helpers'

const QUERIES = [
  '',
  '?council=council-b',
  '?zone=a-w01',
  '?week=2026-11-23',
  '?from=2026-01-01&to=2026-12-31',
  '?sum=C1,C2',
  '?filter=zone_code%3Da-w01',
  '?group_by=zone',
  '?k=1',
  '?exclude=a-w01',
  '?format=csv',
  '?callback=x',
  '?' + 'x=1&'.repeat(200),
]

describe('ISO-06 origin and differencing', () => {
  it('query parameters never change the body of a data file', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const file of ['index.json', ...SNAPSHOT_FILES.map((f) => `${SNAPSHOT_ID}/${f}`)]) {
      const bodies = new Set<string>()
      for (const q of QUERIES) {
        const res = await h.call(req(`/data/${file}${q}`, { token }))
        expect(res.status).toBe(200)
        bodies.add(await res.text())
      }
      expect(bodies.size, file).toBe(1)
    }
  })

  it('serves stored bytes byte for byte (odd bytes too)', async () => {
    const h = harness()
    const odd = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('{ "a" : 1,\r\n "b":"é " }  \n'), 0x00, 0xff])
    h.env.SNAPSHOTS.seed(`snapshots/council-a/${SNAPSHOT_ID}/flows.json`, odd)
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/flows.json?sum=1`, { token: await tokenFor() }))
    expect(res.status).toBe(200)
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(odd)
  })

  it('every data file equals what was stored, with the stated content type', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const file of [...SNAPSHOT_FILES, 'boundary.geojson']) {
      const res = await h.call(req(`/data/${SNAPSHOT_ID}/${file}`, { token }))
      const stored = h.env.SNAPSHOTS.objects.get(`snapshots/council-a/${SNAPSHOT_ID}/${file}`)!
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(stored)
      // The stored metadata says text/html; the Worker never trusts it.
      expect(res.headers.get('content-type')).toBe(
        file.endsWith('.geojson') ? 'application/geo+json; charset=utf-8' : 'application/json; charset=utf-8',
      )
    }
  })

  it('each request reads exactly one stored file (no route combines files)', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const file of ['index.json', ...SNAPSHOT_FILES.map((f) => `${SNAPSHOT_ID}/${f}`)]) {
      const before = h.env.SNAPSHOTS.gets.length
      await h.call(req(`/data/${file}?sum=all`, { token }))
      expect(h.env.SNAPSHOTS.gets.length - before).toBe(1)
    }
  })

  it('there is no route that computes, lists or combines figures', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const path of ['/data/sum', '/data/total.json', '/data/diff', '/data/list', '/data/2026-11-30-r1/', '/data/2026-11-30-r1/all.json']) {
      const res = await h.call(req(path, { token }))
      expect(res.status, path).toBe(404)
    }
    expect(h.env.SNAPSHOTS.gets.every((k) => k.startsWith('snapshots/council-a/'))).toBe(true)
  })

  it('OPTIONS (CORS preflight) → 405 without CORS headers (upload flag on), 404 on /upload with the flag off', async () => {
    for (const [h, path, status] of [
      [harness(), '/', 405],
      [harness(), '/data/index.json', 405],
      [uploadHarness(), '/upload/bulky_waste_collections', 405],
      [harness(), '/upload/bulky_waste_collections', 404],
    ] as const) {
      const res = await h.call(
        req(path, {
          method: 'OPTIONS',
          headers: {
            Origin: 'https://evil.example.test',
            'Access-Control-Request-Method': 'GET',
            'Access-Control-Request-Headers': 'cf-access-jwt-assertion',
          },
        }),
      )
      expect(res.status, path).toBe(status)
      for (const [name] of res.headers) expect(name.toLowerCase().startsWith('access-control-')).toBe(false)
    }
  })

  it('a cross-origin GET gets no CORS header (the browser cannot read the body)', async () => {
    const h = harness()
    const res = await h.call(req('/data/index.json', { token: await tokenFor(), headers: { Origin: 'https://evil.example.test' } }))
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(res.headers.get('access-control-allow-credentials')).toBeNull()
  })
})
