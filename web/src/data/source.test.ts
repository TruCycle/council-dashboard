import { cell, CONTRACT_VERSION, SNAPSHOT_FILES, type SnapshotIndex } from '@council/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filePath, serveSnapshot, snapshotFiles } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import type { Showcase } from './showcase'
import { loadShowcase, loadSnapshotList, SnapshotError, SNAPSHOT_KEYS } from './source'

afterEach(() => {
  vi.restoreAllMocks()
})

function changed(change: (data: Showcase) => void): Showcase {
  const copy = structuredClone(standin)
  change(copy)
  return copy
}

describe('loadShowcase', () => {
  it('reads the index, then the 11 council files of the newest snapshot (not operations.json), and returns them by key', async () => {
    const spy = serveSnapshot()
    const data = await loadShowcase()
    expect(data).toEqual(standin)
    const urls = spy.mock.calls.map(([input]) => String(input))
    expect(urls[0]).toBe('/data/index.json')
    const council = SNAPSHOT_FILES.filter((f) => f !== 'operations.json')
    expect(urls.slice(1).sort()).toEqual(council.map((f) => `/data/2026-11-30-r1/${f}`).sort())
    expect(urls.length).toBe(12)
  })

  it('maps every council file name to one key of the showcase', () => {
    const council = SNAPSHOT_FILES.filter((f) => f !== 'operations.json')
    expect(Object.keys(SNAPSHOT_KEYS).sort()).toEqual([...council].sort())
    expect(SNAPSHOT_KEYS['council-data.json']).toBe('councilData')
    expect(new Set(Object.values(SNAPSHOT_KEYS)).size).toBe(council.length)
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

  it('accepts contract 1.3.0, the version of this build, and 1.2.0 and 1.1.0 (same major: the rule of this guard)', async () => {
    expect(CONTRACT_VERSION).toBe('1.4.0')
    for (const version of ['1.3.0', '1.2.0', '1.1.0']) {
      serveSnapshot(changed((d) => (d.manifest.contract_version = version)))
      await expect(loadShowcase(), version).resolves.toBeTruthy()
      vi.restoreAllMocks()
    }
  })

  it('accepts each cell shape of contract 1.2 and nothing more (1.2 added no cell key)', async () => {
    const shapes = [cell.value(5), cell.zero(), cell.notCaptured(), cell.suppressed(), cell.partialTotal(5), cell.noFigure()]
    expect(shapes.map((c) => Object.keys(c).sort().join(','))).toEqual([
      'state,value',
      'state',
      'state',
      'state',
      'at_least,state',
      'state',
    ])
    for (const shape of shapes) {
      serveSnapshot(changed((d) => (d.overview.counts.C7 = shape)))
      await expect(loadShowcase(), shape.state).resolves.toBeTruthy()
      vi.restoreAllMocks()
    }
    serveSnapshot(changed((d) => (d.overview.counts.C7 = { ...cell.suppressed(), partIds: ['x'] } as never)))
    await expect(loadShowcase()).rejects.toThrow(/key/)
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

  // Review round 2, B2: a figure below the threshold must never reach a screen.
  it('fails on the exact bad cells of review round 2 (B2)', async () => {
    const bad: unknown[] = [
      { state: 'value', value: 3 },
      { state: 'value', value: 0 },
      { state: 'partial_total', at_least: 2 },
    ]
    for (const c of bad) {
      serveSnapshot(changed((d) => ((d.overview.counts as Record<string, unknown>).C3 = c)))
      await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/overview\.json/)
      vi.restoreAllMocks()
      serveSnapshot(changed((d) => ((d.outcomes.rows[1] as { outcomes: Record<string, unknown> }).outcomes.C6 = c)))
      await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/outcomes\.json/)
      vi.restoreAllMocks()
    }
  })

  it('fails on a value or a partial total from 1 to k - 1, in any file', async () => {
    for (let n = 1; n < 5; n++) {
      for (const c of [cell.value(n), cell.partialTotal(n)]) {
        serveSnapshot(changed((d) => (d.flows.frequency = [{ week_start: '2026-11-30', exchanges: c }])))
        await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/flows\.json/)
        vi.restoreAllMocks()
      }
    }
  })

  it('takes k from the manifest: a value or a partial total of 6 passes with k 5 and fails with k 7', async () => {
    for (const c of [cell.value(6), cell.partialTotal(6)]) {
      serveSnapshot(changed((d) => (d.overview.counts.C7 = c)))
      await expect(loadShowcase(), JSON.stringify(c)).resolves.toBeTruthy()
      vi.restoreAllMocks()
      serveSnapshot(
        changed((d) => {
          d.manifest.suppression_k = 7
          d.overview.counts.C7 = c
        }),
      )
      await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/overview\.json: .*counts\.C7 .*7 or more/)
      vi.restoreAllMocks()
    }
  })

  it('fails when the manifest threshold is not a whole number of 5 or more', async () => {
    for (const k of [1, 0, 4, -5, 5.5, '5', null, Number.NaN, Number.POSITIVE_INFINITY]) {
      serveSnapshot(changed((d) => ((d.manifest as unknown as Record<string, unknown>).suppression_k = k)))
      await expect(loadShowcase(), String(k)).rejects.toThrow(/manifest\.json.*suppression_k/)
      vi.restoreAllMocks()
    }
    serveSnapshot(changed((d) => delete (d.manifest as Partial<Showcase['manifest']>).suppression_k))
    await expect(loadShowcase()).rejects.toThrow(/manifest\.json.*suppression_k/)
  })

  it('fails on a value that is not a safe whole number, and on a bad partial total', async () => {
    const bad: unknown[] = [
      { state: 'value', value: 1e300 },
      { state: 'value', value: Number.MAX_SAFE_INTEGER + 2 },
      { state: 'value', value: 5.5 },
      { state: 'partial_total', at_least: -5 },
      { state: 'partial_total', at_least: 5.5 },
      { state: 'partial_total', at_least: '22' },
    ]
    for (const c of bad) {
      serveSnapshot(changed((d) => ((d.overview.counts as Record<string, unknown>).C3 = c)))
      await expect(loadShowcase(), JSON.stringify(c)).rejects.toThrow(/overview\.json/)
      vi.restoreAllMocks()
    }
  })

  it('fails on a cell that carries a figure its state must not have', async () => {
    const bad: unknown[] = [
      { state: 'suppressed', value: 3 },
      { state: 'zero', value: 0 },
      { state: 'not_captured', value: 12 },
      { state: 'no_figure', at_least: 9 },
      { state: 'partial_total', at_least: 22, value: 25 },
      { state: 'value', value: 97, at_least: 90 },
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
    const mondays = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
    serveSnapshot(changed((d) => (d.flows.frequency = all.map((c, i) => ({ week_start: mondays[i]!, exchanges: c })))))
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

describe('KQ-03 gap 5: the snapshots of the index, and a picked snapshot', () => {
  const OLDER = '2026-11-23-r1'
  const older = changed((d) => {
    d.manifest.snapshot_id = OLDER
    d.manifest.week_start = '2026-11-23'
  })
  /** The index of two snapshots, newest first, and the files of both. */
  function serveTwo() {
    const files = snapshotFiles(older)
    const index = structuredClone(snapshotFiles(standin)['/data/index.json']) as SnapshotIndex
    index.snapshots.push({ snapshot_id: OLDER, week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' })
    const overrides: Record<string, { body: unknown }> = { '/data/index.json': { body: index } }
    for (const [path, value] of Object.entries(files)) if (path !== '/data/index.json') overrides[path] = { body: value }
    return serveSnapshot(standin, overrides)
  }

  it('lists the snapshots of the index, newest first, and reads index.json only', async () => {
    const spy = serveTwo()
    const list = await loadSnapshotList()
    expect(list.map((s) => s.snapshot_id)).toEqual(['2026-11-30-r1', OLDER])
    expect(list[1]).toEqual({ snapshot_id: OLDER, week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' })
    expect(spy.mock.calls.map(([input]) => String(input))).toEqual(['/data/index.json'])
  })

  it('fails on an index entry with a bad id, a week that is not a Monday or a bad revision', async () => {
    for (const bad of [
      { snapshot_id: '../x', week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' },
      { snapshot_id: OLDER, week_start: '2026-11-24', revision: 1, published_at: '2026-11-30T06:00:00Z' },
      { snapshot_id: OLDER, week_start: '2026-11-23', revision: 0, published_at: '2026-11-30T06:00:00Z' },
      { snapshot_id: OLDER, week_start: '2026-11-23', revision: 1 },
    ]) {
      vi.restoreAllMocks()
      serveSnapshot(standin, { '/data/index.json': { body: { council_id: 'x', snapshots: [bad] } } })
      await expect(loadSnapshotList()).rejects.toBeInstanceOf(SnapshotError)
    }
  })

  it('loads the files of a snapshot that the index names, with the same checks', async () => {
    const spy = serveTwo()
    const data = await loadShowcase(undefined, OLDER)
    expect(data.manifest.snapshot_id).toBe(OLDER)
    const urls = spy.mock.calls.map(([input]) => String(input))
    expect(urls[0]).toBe('/data/index.json')
    for (const url of urls.slice(1)) expect(url.startsWith(`/data/${OLDER}/`)).toBe(true)
  })

  it('refuses a snapshot id that the index does not name, and reads no file with it', async () => {
    const spy = serveTwo()
    await expect(loadShowcase(undefined, '2026-11-16-r1')).rejects.toBeInstanceOf(SnapshotError)
    await expect(loadShowcase(undefined, '../other')).rejects.toBeInstanceOf(SnapshotError)
    expect(spy.mock.calls.every(([input]) => String(input) === '/data/index.json')).toBe(true)
  })
})
