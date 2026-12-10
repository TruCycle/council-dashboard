import { SNAPSHOT_FILES } from '@council/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filePath, serveSnapshot } from '../test/serveSnapshot'
import { standin, standinOperations } from '../test/standin'
import { assertOperations } from './assertSnapshot'
import { COUNCIL_FILES, loadOperations, loadShowcase, SnapshotError, STAFF_ONLY_FILES } from './source'

afterEach(() => {
  vi.restoreAllMocks()
})

const OPS = filePath(standin, 'operations.json')

describe('the council load never reads a staff-only file', () => {
  it('splits the files of the contract into council files and staff-only files', () => {
    expect(STAFF_ONLY_FILES).toEqual(['operations.json'])
    expect([...COUNCIL_FILES, ...STAFF_ONLY_FILES].sort()).toEqual([...SNAPSHOT_FILES].sort())
  })

  it('loads every screen of an officer when the Worker answers 404 for operations.json', async () => {
    const spy = serveSnapshot(standin, { [OPS]: { status: 404, text: 'Not found' } })
    await expect(loadShowcase()).resolves.toEqual(standin)
    expect(spy.mock.calls.map(([input]) => String(input))).not.toContain(OPS)
  })
})

describe('loadOperations: the staff check', () => {
  it('returns the operations file when the Worker serves it (role staff)', async () => {
    const spy = serveSnapshot(standin, { [OPS]: { body: standinOperations } })
    await expect(loadOperations()).resolves.toEqual({
      status: 'staff',
      snapshotId: standin.manifest.snapshot_id,
      operations: standinOperations,
    })
    const urls = spy.mock.calls.map(([input]) => String(input))
    expect(urls).toEqual(['/data/index.json', OPS])
    for (const [, init] of spy.mock.calls) {
      expect(init?.method ?? 'GET').toBe('GET')
      expect(init?.body).toBeUndefined()
    }
  })

  it('returns "officer" when the Worker answers 404 (it does so for every role but staff)', async () => {
    serveSnapshot(standin, { [OPS]: { status: 404, text: 'Not found' } })
    await expect(loadOperations()).resolves.toEqual({ status: 'officer' })
  })

  it('fails on any other answer: 500, not JSON, or a bad shape', async () => {
    for (const reply of [{ status: 500, text: 'error' }, { text: '<!doctype html>' }, { body: { builder_run: null } }]) {
      serveSnapshot(standin, { [OPS]: reply })
      await expect(loadOperations(), JSON.stringify(reply)).rejects.toThrow(SnapshotError)
      vi.restoreAllMocks()
    }
  })

  it('fails when the index cannot be read: that is not a 404 of the staff file', async () => {
    serveSnapshot(standin, { '/data/index.json': { status: 404, text: 'Not found' } })
    await expect(loadOperations()).rejects.toThrow(/index\.json/)
  })
})

describe('assertOperations', () => {
  const good = () => structuredClone(standinOperations) as unknown as Record<string, Record<string, unknown> | unknown[]>

  it('accepts the stand-in file and a file with no isolation results', () => {
    expect(assertOperations(good())).toEqual(standinOperations)
    expect(assertOperations({ ...good(), isolation_tests: [] }).isolation_tests).toEqual([])
  })

  it('refuses a file of a bad shape', () => {
    const run = (change: Record<string, unknown>) => ({ ...good(), builder_run: { ...(good().builder_run as object), ...change } })
    const bad: unknown[] = [
      null,
      [],
      { isolation_tests: [] },
      { ...good(), isolation_tests: 'all passed' },
      { ...good(), isolation_tests: [{ id: 'ISO-01', passed: 'yes' }] },
      { ...good(), isolation_tests: [{ id: '<b>', passed: true }] },
      run({ events_read: -1 }),
      run({ events_read: 1.5 }),
      run({ events_rejected: '0' }),
      run({ sum_rule_passed: 'true' }),
      run({ started_at: 'yesterday' }),
      run({ finished_at: undefined }),
    ]
    for (const b of bad) expect(() => assertOperations(b), JSON.stringify(b)).toThrow(SnapshotError)
  })

  it('refuses a cell in the operations file: it holds run facts, never a figure of residents', () => {
    expect(() => assertOperations({ ...good(), extra: { state: 'value', value: 9 } })).toThrow(/cell/)
  })
})
