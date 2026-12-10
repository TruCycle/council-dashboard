// Review 4 minor 4: the Worker tells the web app the role of the verified
// token on /data/index.json (header X-Council-Role). The web app asks for
// operations.json only when the Worker says "staff", so an officer screen
// makes no request that ends in a 404. The Worker still decides each request:
// operations.json stays a 404 for an officer.
import { describe, expect, it } from 'vitest'
import { SNAPSHOT_ID, harness, req, tokenFor } from './test/helpers'

describe('minor 4: role hint on the snapshot index', () => {
  it('an officer token gets X-Council-Role: officer on GET and HEAD /data/index.json', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    for (const method of ['GET', 'HEAD']) {
      const res = await h.call(req('/data/index.json', { method, token }))
      expect(res.status, method).toBe(200)
      expect(res.headers.get('x-council-role'), method).toBe('officer')
    }
  })

  it('a staff token gets X-Council-Role: staff', async () => {
    const h = harness()
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-a', 'staff') }))
    expect(res.status).toBe(200)
    expect(res.headers.get('x-council-role')).toBe('staff')
  })

  it('the role comes from the token only: a role header, cookie or query in the request is ignored', async () => {
    const h = harness()
    const res = await h.call(
      req('/data/index.json?role=staff&council_role=staff', {
        token: await tokenFor('council-a'),
        headers: { 'X-Council-Role': 'staff', 'Council-Role': 'staff', Cookie: 'council_role=staff' },
      }),
    )
    expect(res.headers.get('x-council-role')).toBe('officer')
  })

  it('the index body is the same for both roles: the hint adds no data', async () => {
    const h = harness()
    const officer = await h.call(req('/data/index.json', { token: await tokenFor('council-a') }))
    const staff = await h.call(req('/data/index.json', { token: await tokenFor('council-a', 'staff') }))
    expect(await officer.text()).toBe(await staff.text())
  })

  it('only the index carries the hint, and the hint is not sent without a valid token', async () => {
    const h = harness()
    const token = await tokenFor('council-a', 'staff')
    for (const path of [`/data/${SNAPSHOT_ID}/overview.json`, `/data/${SNAPSHOT_ID}/operations.json`, '/data/unknown', '/']) {
      const res = await h.call(req(path, { token }))
      expect(res.headers.get('x-council-role'), path).toBeNull()
    }
    const none = await h.call(req('/data/index.json'))
    expect(none.status).toBe(401)
    expect(none.headers.get('x-council-role')).toBeNull()
    const foreign = await h.call(req('/data/index.json', { token: await tokenFor('council-z') }))
    expect(foreign.status).toBe(403)
    expect(foreign.headers.get('x-council-role')).toBeNull()
  })

  it('the Worker still answers 404 to an officer for operations.json', async () => {
    const h = harness()
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/operations.json`, { token: await tokenFor('council-a') }))
    expect(res.status).toBe(404)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('a missing index (404) carries no hint', async () => {
    const h = harness()
    h.env.SNAPSHOTS.objects.delete('snapshots/council-a/index.json')
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-a', 'staff') }))
    expect(res.status).toBe(404)
    expect(res.headers.get('x-council-role')).toBeNull()
  })
})
