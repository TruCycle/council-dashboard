// ISO-01: path traversal and encoding attacks never reach another council.
import { describe, expect, it } from 'vitest'
import { ATTACK_PATHS } from './test/attack-paths'
import { SNAPSHOT_ID, harness, req, tokenFor } from './test/helpers'

// Note: a request URL is parsed before the Worker sees it (WHATWG URL in tests,
// URL normalisation at the Cloudflare edge). Dot segments, also `%2e%2e`, and
// backslashes are resolved there: `/data/../council-b/index.json` arrives as
// `/council-b/index.json`. Such a path is outside `/data/`, and the app route
// refuses every JSON, GeoJSON, encoded or odd path, so it is still a 404.
describe('ISO-01 path', () => {
  for (const path of ATTACK_PATHS) {
    it(`404 for ${JSON.stringify(path.slice(0, 70))}`, async () => {
      const h = harness()
      const res = await h.call(req(path, { token: await tokenFor('council-a') }))
      expect(res.status).toBe(404)
      expect(await res.text()).toBe('Not found\n')
      for (const key of h.env.SNAPSHOTS.gets) expect(key.startsWith('snapshots/council-a/')).toBe(true)
      expect(h.env.ASSETS.calls).toEqual([])
    })
  }

  it('the same attacks as staff are also 404 and read only council-a keys', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    const statuses = new Set<number>()
    const bodies = new Set<string>()
    for (const path of ATTACK_PATHS) {
      const res = await h.call(req(path, { token }))
      statuses.add(res.status)
      bodies.add(await res.text())
    }
    expect([...statuses]).toEqual([404])
    expect([...bodies]).toEqual(['Not found\n'])
    expect(h.env.SNAPSHOTS.gets.every((k) => k.startsWith('snapshots/council-a/'))).toBe(true)
  })

  it('a missing file of council-a has the same 404 body as an attack', async () => {
    const h = harness()
    const res = await h.call(req('/data/2026-01-05-r1/overview.json', { token: await tokenFor('council-a') }))
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found\n')
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/2026-01-05-r1/overview.json'])
  })

  it('a valid path reads exactly one key, under the token council', async () => {
    const h = harness()
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/overview.json`, { token: await tokenFor('council-a') }))
    expect(res.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual([`snapshots/council-a/${SNAPSHOT_ID}/overview.json`])
  })

  it('a dot path that resolves to an app path gets only the app shell, never storage', async () => {
    const h = harness()
    const res = await h.call(req('/data/..', { token: await tokenFor('council-a') }))
    expect(new URL('https://x.test/data/..').pathname).toBe('/')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<title>app</title>')
    expect(h.env.SNAPSHOTS.gets).toEqual([])
    expect(h.env.ASSETS.calls).toEqual(['/'])
  })
})
