import { describe, expect, it } from 'vitest'
import { AUD, harness, req, tokenFor, uploadHarness } from './test/helpers'

const METHODS = ['PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE', 'CONNECT', 'PROPFIND', 'FOO']

describe('router: methods', () => {
  for (const path of ['/', '/zones', '/data/index.json', '/data/2026-11-30-r1/overview.json', '/anything']) {
    for (const method of [...METHODS, 'POST']) {
      if (method === 'TRACE' || method === 'CONNECT') continue // not constructible in Node fetch
      it(`${method} ${path} → 405 with Allow: GET, HEAD`, async () => {
        const h = harness()
        const res = await h.call(req(path, { method, token: await tokenFor() }))
        expect(res.status).toBe(405)
        expect(res.headers.get('allow')).toBe('GET, HEAD')
        expect(h.env.SNAPSHOTS.gets).toEqual([])
        expect(h.env.ASSETS.calls).toEqual([])
      })
    }
  }

  for (const method of ['GET', 'HEAD', ...METHODS]) {
    if (method === 'TRACE' || method === 'CONNECT') continue
    it(`${method} /upload/bulky_waste_collections → 405 with Allow: POST (upload flag on)`, async () => {
      const h = uploadHarness()
      const res = await h.call(req('/upload/bulky_waste_collections', { method, token: await tokenFor() }))
      expect(res.status).toBe(405)
      expect(res.headers.get('allow')).toBe('POST')
      expect(h.env.UPLOADS.puts).toEqual([])
    })
  }

  it('answers 405 also without a token (no data is read)', async () => {
    const h = harness()
    const res = await h.call(req('/data/index.json', { method: 'DELETE' }))
    expect(res.status).toBe(405)
    expect(h.jwksCalls).toEqual([])
  })
})

describe('router: app route', () => {
  it('serves the app from ASSETS only after the token check', async () => {
    const h = harness()
    const anonymous = await h.call(req('/'))
    expect(anonymous.status).toBe(401)
    expect(h.env.ASSETS.calls).toEqual([])
    const res = await h.call(req('/', { token: await tokenFor() }))
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<title>app</title>')
    expect(h.env.ASSETS.calls).toEqual(['/'])
  })

  it('serves client routes through ASSETS', async () => {
    const h = harness()
    const res = await h.call(req('/zones', { token: await tokenFor() }))
    expect(res.status).toBe(200)
    expect(h.env.ASSETS.calls).toEqual(['/zones'])
  })

  it('never sends a /data path to ASSETS', async () => {
    const h = harness()
    const token = await tokenFor()
    for (const path of ['/data/index.json', '/data/x', '/data', '/DATA/index.json', '/Data/2026-11-30-r1/overview.json']) {
      await h.call(req(path, { token }))
    }
    expect(h.env.ASSETS.calls).toEqual([])
  })

  it('serves the S9 CSV templates through ASSETS, after the token check (review 4 SF-5)', async () => {
    const h = harness()
    expect((await h.call(req('/templates/bulky_waste_collections.csv'))).status).toBe(401)
    expect(h.env.ASSETS.calls).toEqual([])
    const token = await tokenFor()
    const res = await h.call(req('/templates/bulky_waste_collections.csv', { token }))
    expect(res.status).toBe(200)
    expect(h.env.ASSETS.calls).toEqual(['/templates/bulky_waste_collections.csv'])
    const other = await h.call(req('/templates/resident_list.csv', { token }))
    expect(other.status).toBe(404)
    expect(h.env.ASSETS.calls).toHaveLength(1)
  })

  it('replaces a 404 from ASSETS with the plain 404', async () => {
    const h = harness()
    h.env.ASSETS.fetch = async () => new Response('asset 404 page /secret/path', { status: 404 })
    const res = await h.call(req('/missing', { token: await tokenFor() }))
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found\n')
  })

  it('HEAD on the app returns no body', async () => {
    const h = harness()
    const res = await h.call(req('/', { method: 'HEAD', token: await tokenFor() }))
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('')
  })
})

describe('router: configuration fails closed', () => {
  const badConfigs: [string, Record<string, unknown>][] = [
    ['no team domain', { ACCESS_TEAM_DOMAIN: undefined }],
    ['placeholder team domain', { ACCESS_TEAM_DOMAIN: 'REPLACE_ME.cloudflareaccess.com' }],
    ['team domain with a path', { ACCESS_TEAM_DOMAIN: 'team.example.test/evil' }],
    ['team domain with a scheme', { ACCESS_TEAM_DOMAIN: 'https://team.example.test' }],
    ['no audience', { ACCESS_AUD: undefined }],
    ['empty audience', { ACCESS_AUD: '' }],
    ['placeholder audience', { ACCESS_AUD: 'REPLACE_ME' }],
    ['no council list', { ALLOWED_COUNCILS: undefined }],
    ['empty council list', { ALLOWED_COUNCILS: ' , ' }],
    ['bad council in list', { ALLOWED_COUNCILS: 'council-a,../x' }],
    ['no SNAPSHOTS binding', { SNAPSHOTS: undefined }],
    ['no UPLOADS binding', { UPLOADS: undefined }],
    ['no ASSETS binding', { ASSETS: undefined }],
    ['audience not a string', { ACCESS_AUD: 42 }],
  ]
  for (const [name, overrides] of badConfigs) {
    it(`500 with no detail: ${name}`, async () => {
      const h = harness(overrides)
      const res = await h.call(req('/data/index.json', { token: await tokenFor() }))
      expect(res.status).toBe(500)
      const body = await res.text()
      expect(body).toBe('Server error\n')
      expect(body).not.toContain(AUD)
    })
  }

  it('500 (never allow) when the code throws', async () => {
    const h = harness()
    h.env.SNAPSHOTS.get = async () => {
      throw new Error('boom snapshots/council-a/index.json')
    }
    const res = await h.call(req('/data/index.json', { token: await tokenFor() }))
    expect(res.status).toBe(500)
    expect(await res.text()).toBe('Server error\n')
  })

  it('503 when the key set cannot be fetched', async () => {
    const h = harness({}, {
      fetchJwks: async () => {
        throw new Error('down')
      },
    })
    const res = await h.call(req('/data/index.json', { token: await tokenFor() }))
    expect(res.status).toBe(503)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })
})
