// ISO-04: as council-a, no response ever holds council-b or council-c data.
import { SNAPSHOT_FILES } from '@council/contracts'
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { ATTACK_PATHS } from './test/attack-paths'
import { B_ONLY_SNAPSHOT_ID, SNAPSHOT_ID, harness, req, tokenFor } from './test/helpers'

const VALID_PATHS = ['/data/index.json', ...[...SNAPSHOT_FILES, 'boundary.geojson'].map((f) => `/data/${SNAPSHOT_ID}/${f}`)]

const CRAFTED_PATHS = [
  ...ATTACK_PATHS,
  ...SNAPSHOT_FILES.map((f) => `/data/${B_ONLY_SNAPSHOT_ID}/${f}`),
  ...SNAPSHOT_FILES.map((f) => `/data/council-b/${SNAPSHOT_ID}/${f}`),
  ...SNAPSHOT_FILES.map((f) => `/data/${SNAPSHOT_ID}/../../council-c/${SNAPSHOT_ID}/${f}`),
  `/data/${SNAPSHOT_ID}/overview.json?council=council-b`,
  `/data/${SNAPSHOT_ID}/overview.json?council_id=council-c`,
  '/data/index.json?council=council-b',
  '/data/index.json#council-b',
  '/?council=council-b',
  '/zones?council=council-b',
  '/council-b',
  '/council-c/index.json',
  '/b-w01',
]

const FORBIDDEN = [/CANARY/, /council-b/, /council-c/, /\b[bc]-w\d{2}\b/]

async function sweep(role: string | undefined) {
  const h = harness()
  const token = await tokenFor('council-a', role)
  const results: { path: string; status: number; body: string }[] = []
  for (const path of [...VALID_PATHS, ...CRAFTED_PATHS]) {
    for (const method of ['GET', 'HEAD']) {
      const res = await h.call(req(path, { method, token }))
      results.push({ path, status: res.status, body: await res.text() })
    }
  }
  return { h, results }
}

describe('ISO-04 canary', () => {
  it('has 50 or more crafted paths', () => {
    expect(CRAFTED_PATHS.length).toBeGreaterThanOrEqual(50)
    expect(CANARY).toMatch(/^CANARY-/)
  })

  for (const role of [undefined, 'officer', 'staff']) {
    it(`as council-a (${role ?? 'default role'}): no body holds another council's data`, async () => {
      const { h, results } = await sweep(role)
      for (const { path, body } of results) {
        for (const pattern of FORBIDDEN) expect(pattern.test(body), `${path} ${pattern}`).toBe(false)
      }
      for (const key of h.env.SNAPSHOTS.gets) expect(key.startsWith('snapshots/council-a/')).toBe(true)
    })
  }

  it('as council-a staff: every valid path is served, including operations.json', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const path of VALID_PATHS) {
      const res = await h.call(req(path, { token }))
      expect(res.status, path).toBe(200)
      expect(await res.text()).toContain('"council_id":"council-a"')
    }
  })

  it('as council-a officer: operations.json is 404 and every other valid path is served', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'officer')
    for (const path of VALID_PATHS) {
      const res = await h.call(req(path, { token }))
      expect(res.status, path).toBe(path.endsWith('/operations.json') ? 404 : 200)
    }
    expect(h.env.SNAPSHOTS.gets).not.toContain(`snapshots/council-a/${SNAPSHOT_ID}/operations.json`)
  })

  it('the seeded council-b data does hold the canary (the test can fail)', async () => {
    const h = harness()
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/overview.json`, { token: await tokenFor('council-b') }))
    expect(await res.text()).toContain(CANARY)
  })
})
