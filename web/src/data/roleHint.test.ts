// Review 4 minor 4: an officer screen must not request operations.json, so
// that the browser logs no 404. The Worker sends X-Council-Role on
// /data/index.json, from the verified token. loadOperations asks for
// operations.json only when that header is "staff", or when the header is
// absent (a server without the hint: the old behaviour, the Worker decides).
// The hint never gives data: a "staff" hint with a 404 is still "officer".
import { afterEach, describe, expect, it, vi } from 'vitest'
import { snapshotFiles } from '../test/serveSnapshot'
import { standin, standinOperations } from '../test/standin'
import { loadOperations, SnapshotError } from './source'

const OPS = `/data/${standin.manifest.snapshot_id}/operations.json`

afterEach(() => {
  vi.restoreAllMocks()
})

/** The network: index.json with an optional role header, and operations.json as given. */
function serve(role: string | null, ops: { status: number; body?: unknown }) {
  const files = snapshotFiles(standin)
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const path = String(input)
    if (path === '/data/index.json') {
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (role !== null) headers['x-council-role'] = role
      return Promise.resolve(new Response(JSON.stringify(files[path]), { status: 200, headers }))
    }
    if (path === OPS) return Promise.resolve(new Response(JSON.stringify(ops.body ?? null), { status: ops.status }))
    return Promise.resolve(new Response('Not found', { status: 404 }))
  })
}

const urls = (spy: ReturnType<typeof serve>) => spy.mock.calls.map(([input]) => String(input))

describe('minor 4: loadOperations follows the role hint of the Worker', () => {
  it('hint "officer": officer, and operations.json is not requested (no 404 in the console)', async () => {
    const spy = serve('officer', { status: 404 })
    await expect(loadOperations()).resolves.toEqual({ status: 'officer' })
    expect(urls(spy)).toEqual(['/data/index.json'])
  })

  it.each(['', 'Staff', 'STAFF', 'admin', 'officer staff', 'staff, staff'])('any hint other than exactly "staff" (%j) is officer, with no request', async (role) => {
    const spy = serve(role, { status: 200, body: standinOperations })
    await expect(loadOperations()).resolves.toEqual({ status: 'officer' })
    expect(urls(spy)).toEqual(['/data/index.json'])
  })

  it('hint "staff": operations.json is requested and returned', async () => {
    const spy = serve('staff', { status: 200, body: standinOperations })
    await expect(loadOperations()).resolves.toEqual({
      status: 'staff',
      snapshotId: standin.manifest.snapshot_id,
      operations: standinOperations,
    })
    expect(urls(spy)).toEqual(['/data/index.json', OPS])
  })

  it('hint "staff" does not trust itself: a 404 from the Worker is still officer', async () => {
    serve('staff', { status: 404 })
    await expect(loadOperations()).resolves.toEqual({ status: 'officer' })
  })

  it('hint "staff" with a bad operations file is an error, never staff', async () => {
    serve('staff', { status: 200, body: { builder_run: null } })
    await expect(loadOperations()).rejects.toThrow(SnapshotError)
  })

  it('no hint (a server without it): operations.json is requested, as before', async () => {
    const spy = serve(null, { status: 404 })
    await expect(loadOperations()).resolves.toEqual({ status: 'officer' })
    expect(urls(spy)).toEqual(['/data/index.json', OPS])
  })
})
