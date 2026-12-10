import { cell, CONTRACT_VERSION, SNAPSHOT_FILES } from '@council/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filePath, serveSnapshot, snapshotFiles } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import type { Showcase } from './showcase'
import { loadShowcase, SnapshotError, SNAPSHOT_KEYS } from './source'

afterEach(() => {
  vi.restoreAllMocks()
})

function changed(change: (data: Showcase) => void): Showcase {
  const copy = structuredClone(standin)
  change(copy)
  return copy
}

describe('loadShowcase', () => {
  it('reads the index, then the 12 files of the newest snapshot, and returns them by key', async () => {
    const spy = serveSnapshot()
    const data = await loadShowcase()
    expect(data).toEqual(standin)
    const urls = spy.mock.calls.map(([input]) => String(input))
    expect(urls[0]).toBe('/data/index.json')
    expect(urls.slice(1).sort()).toEqual(SNAPSHOT_FILES.map((f) => `/data/2026-11-30-r1/${f}`).sort())
    expect(urls.length).toBe(13)
  })

  it('maps every file name to one key of the showcase', () => {
    expect(Object.keys(SNAPSHOT_KEYS).sort()).toEqual([...SNAPSHOT_FILES].sort())
    expect(SNAPSHOT_KEYS['council-data.json']).toBe('councilData')
    expect(new Set(Object.values(SNAPSHOT_KEYS)).size).toBe(SNAPSHOT_FILES.length)
    expect(Object.values(SNAPSHOT_KEYS).sort()).toEqual(Object.keys(standin).sort())
  })

  it('only reads: GET, same origin, no body, no cache, and never a council in the path', async () => {
    const spy = serveSnapshot()
    await loadShowcase()
    for (const [input, init] of spy.mock.calls) {
      expect(String(input)).toMatch(/^\/data\/[a-z0-9./-]+\.json$/)
      expect(String(input)).not.toContain(standin.manifest.council.id)
      expect(init?.method ?? 'GET').toBe('GET')
      expect(init?.body).toBeUndefined()
      expect(init?.credentials).toBe('same-origin')
      expect(init?.cache).toBe('no-store')
    }
  })

  it('takes the first snapshot of the index: the newest', async () => {
    const files = snapshotFiles(standin)
    const index = structuredClone(files['/data/index.json']) as { snapshots: { snapshot_id: string }[] }
    index.snapshots.push({ ...(index.snapshots[0] as { snapshot_id: string }), snapshot_id: '2026-11-23-r1' })
    const spy = serveSnapshot(standin, { '/data/index.json': { body: index } })
    await loadShowcase()
    expect(spy.mock.calls.some(([input]) => String(input).includes('2026-11-23-r1'))).toBe(false)
  })

  it('fails when the index is not found', async () => {
    serveSnapshot(standin, { '/data/index.json': { status: 404, text: 'Not found' } })
    await expect(loadShowcase()).rejects.toThrow(SnapshotError)
    await expect(loadShowcase()).rejects.toThrow(/index\.json.*404/)
  })

  it('fails when the index has no snapshot', async () => {
    serveSnapshot(standin, { '/data/index.json': { body: { council_id: 'council-a', snapshots: [] } } })
    await expect(loadShowcase()).rejects.toThrow(/no snapshot/i)
  })

  it('fails when the snapshot id is not a safe id, and reads no file with it', async () => {
    for (const id of ['../other', 'A/B', '', 'x'.repeat(80), 'a b']) {
      const spy = serveSnapshot(standin, {
        '/data/index.json': { body: { council_id: 'council-a', snapshots: [{ snapshot_id: id }] } },
      })
      await expect(loadShowcase()).rejects.toThrow(/snapshot id/i)
      expect(spy.mock.calls.length).toBe(1)
      spy.mockRestore()
    }
  })

  it('fails when one file returns 500', async () => {
    serveSnapshot(standin, { [filePath(standin, 'zones.json')]: { status: 500, text: 'error' } })
    await expect(loadShowcase()).rejects.toThrow(/zones\.json.*500/)
  })

  it('fails when one file is not JSON (for example the HTML page of the app)', async () => {
    serveSnapshot(standin, { [filePath(standin, 'funnel.json')]: { text: '<!doctype html><html></html>' } })
    await expect(loadShowcase()).rejects.toThrow(/funnel\.json.*JSON/)
  })

  it('fails when a file is not an object', async () => {
    for (const body of [[], null, 'text', 7]) {
      serveSnapshot(standin, { [filePath(standin, 'exports.json')]: { body } })
      await expect(loadShowcase()).rejects.toThrow(/exports\.json.*object/)
      vi.restoreAllMocks()
    }
  })

  it('fails when the contract has another major version', async () => {
    serveSnapshot(changed((d) => (d.manifest.contract_version = '2.0.0')))
    await expect(loadShowcase()).rejects.toThrow(/contract/i)
    vi.restoreAllMocks()
    serveSnapshot(changed((d) => (d.manifest.contract_version = 'latest')))
    await expect(loadShowcase()).rejects.toThrow(/contract/i)
  })

  it('accepts another minor version of the same major', async () => {
    const major = CONTRACT_VERSION.split('.')[0]
    serveSnapshot(changed((d) => (d.manifest.contract_version = `${major}.99.0`)))
    await expect(loadShowcase()).resolves.toBeTruthy()
  })

  it('fails when the snapshot is not synthetic (until Gate B)', async () => {
    serveSnapshot(changed((d) => (d.manifest.synthetic = false)))
    await expect(loadShowcase()).rejects.toThrow(/synthetic/i)
    vi.restoreAllMocks()
    serveSnapshot(changed((d) => delete (d.manifest as Partial<Showcase['manifest']>).synthetic))
    await expect(loadShowcase()).rejects.toThrow(/synthetic/i)
  })

  it('fails when the manifest is of another snapshot than the index names', async () => {
    const other = changed((d) => (d.manifest.snapshot_id = '2026-11-23-r1'))
    serveSnapshot(standin, { [filePath(standin, 'manifest.json')]: { body: other.manifest } })
    await expect(loadShowcase()).rejects.toThrow(/snapshot/i)
  })

  it('fails when a cell has an unknown state, a bad value or no state', async () => {
    const bad: unknown[] = [
      { state: 'hidden' },
      { state: 'value' },
      { state: 'value', value: '97' },
      { state: 'value', value: -1 },
      { state: 'value', value: 1.5 },
      { state: 'partial_total' },
      { value: 97 },
      null,
      97,
    ]
    for (const c of bad) {
      serveSnapshot(changed((d) => ((d.overview.counts as Record<string, unknown>).C3 = c)))
      await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/overview\.json/)
      vi.restoreAllMocks()
    }
  })

  it('checks cells deep in every file, not only the overview', async () => {
    serveSnapshot(changed((d) => ((d.zones.zones[7] as { measures: Record<string, unknown> }).measures.listed = { state: 'secret' })))
    await expect(loadShowcase()).rejects.toThrow(/zones\.json.*state/)
    vi.restoreAllMocks()
    serveSnapshot(changed((d) => ((d.outcomes.rows[2] as { outcomes: Record<string, unknown> }).outcomes.C6 = { state: 'value', value: null })))
    await expect(loadShowcase()).rejects.toThrow(/outcomes\.json/)
  })

  it('fails when a part that a screen reads is missing', async () => {
    serveSnapshot(changed((d) => delete (d.overview.counts as Partial<Showcase['overview']['counts']>).C6))
    await expect(loadShowcase()).rejects.toThrow(/overview\.json/)
    vi.restoreAllMocks()
    serveSnapshot(changed((d) => ((d.zones as unknown as Record<string, unknown>).zones = 'none')))
    await expect(loadShowcase()).rejects.toThrow(/zones\.json/)
  })

  it('accepts every cell state of the contract', async () => {
    const all = [cell.value(9), cell.zero(), cell.notCaptured(), cell.suppressed(), cell.partialTotal(22), cell.noFigure()]
    serveSnapshot(changed((d) => (d.flows.frequency = all.map((c) => ({ week_start: '2026-11-30', exchanges: c })))))
    await expect(loadShowcase()).resolves.toBeTruthy()
  })

  it('passes the signal to every request and stops when it is aborted', async () => {
    const spy = serveSnapshot()
    const controller = new AbortController()
    await loadShowcase(controller.signal)
    for (const [, init] of spy.mock.calls) expect(init?.signal).toBe(controller.signal)

    spy.mockClear()
    controller.abort()
    await expect(loadShowcase(controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(spy.mock.calls.length).toBe(1)
  })

  it('stops between the index and the files when the signal is aborted there', async () => {
    const controller = new AbortController()
    const files = snapshotFiles(standin)
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
      const body = JSON.stringify(files[String(input)])
      controller.abort()
      return Promise.resolve(new Response(body))
    })
    await expect(loadShowcase(controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(spy.mock.calls.length).toBeLessThanOrEqual(13)
  })
})
