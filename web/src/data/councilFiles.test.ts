import { SNAPSHOT_FILES, cell, type CouncilData, type Exports, type SnapshotFile } from '@council/contracts'
import { showcaseFiles } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { withCouncilFiles } from '../test/councilFiles'
import { standin } from '../test/standin'
import { assertSnapshot, SnapshotError, SNAPSHOT_KEYS } from './assertSnapshot'
import type { Showcase } from './showcase'

function files(data: Showcase): Record<SnapshotFile, unknown> {
  return Object.fromEntries(SNAPSHOT_FILES.map((f) => [f, data[SNAPSHOT_KEYS[f]]])) as Record<SnapshotFile, unknown>
}

function check(change: (council: CouncilData, exports: Exports) => void): () => Showcase {
  const data = withCouncilFiles()
  change(data.councilData, data.exports)
  return () => assertSnapshot(data.manifest.snapshot_id, files(data))
}

describe('assertSnapshot: council-data.json and exports.json (silo KF)', () => {
  it('accepts the stand-in, the stand-in with council data, and the published showcase of the fixtures', () => {
    expect(() => assertSnapshot(standin.manifest.snapshot_id, files(standin))).not.toThrow()
    expect(check(() => undefined)).not.toThrow()
    const published = showcaseFiles as unknown as Record<SnapshotFile, unknown>
    const id = (published['manifest.json'] as { snapshot_id: string }).snapshot_id
    expect(() => assertSnapshot(id, published)).not.toThrow()
  })

  const bad: [string, (c: CouncilData, e: Exports) => void][] = [
    ['uploads is not a list', (c) => ((c as unknown as { uploads: unknown }).uploads = {})],
    ['comparisons is missing', (c) => delete (c as Partial<CouncilData>).comparisons],
    ['an upload of an unknown dataset', (c) => ((c.uploads[0] as { dataset: string }).dataset = 'residents')],
    ['an upload of an unknown status', (c) => ((c.uploads[0] as { status: string }).status = 'live')],
    ['an upload with version 0', (c) => (c.uploads[0]!.version = 0)],
    ['an upload with a negative row count', (c) => (c.uploads[0]!.row_count = -1)],
    ['an upload with a date that is not ISO', (c) => (c.uploads[0]!.period_start = '01/11/2026')],
    ['an upload with no source system', (c) => delete (c.uploads[0] as Partial<CouncilData['uploads'][0]>).source_system],
    ['an upload with no reported_to', (c) => ((c.uploads[0] as { reported_to: unknown }).reported_to = 3)],
    ['an upload with no uploader role', (c) => ((c.uploads[0] as { uploaded_by_role: unknown }).uploaded_by_role = null)],
    ['an upload with a bad time', (c) => (c.uploads[0]!.uploaded_at = 'yesterday')],
    ['an upload with an unsafe id', (c) => (c.uploads[0]!.upload_id = '../x')],
    ['a comparison with no label', (c) => ((c.comparisons[0] as { label: unknown }).label = 1)],
    ['a comparison with no TruCycle cell', (c) => delete (c.comparisons[0] as { trucycle?: unknown }).trucycle],
    ['a TruCycle cell with a hidden figure', (c) => ((c.comparisons[1] as { trucycle: unknown }).trucycle = { state: 'suppressed', value: 3 })],
    ['a council figure that says it is TruCycle', (c) => ((c.comparisons[0]!.council as { source: string }).source = 'trucycle')],
    ['a council figure that is a cell', (c) => ((c.comparisons[0] as { council: unknown }).council = cell.value(9))],
    ['a council figure that is not a number', (c) => ((c.comparisons[0]!.council as { value: unknown }).value = '2310')],
    ['a council figure below zero', (c) => (c.comparisons[0]!.council!.value = -4)],
    ['a council figure with no unit', (c) => delete (c.comparisons[0]!.council as { unit?: string }).unit],
    ['a council figure of an upload that is not in the list', (c) => (c.comparisons[0]!.council!.upload_id = 'upl-t-9999')],
    ['a council figure of another version of the upload', (c) => (c.comparisons[0]!.council!.version = 1)],
    ['history is not a list', (_c, e) => ((e as unknown as { history: unknown }).history = 'none')],
    ['an export with no file name', (_c, e) => delete (e.history[0] as { file?: string }).file],
    ['an export with an unsafe snapshot id', (_c, e) => (e.history[0]!.snapshot_id = 'A B')],
    ['an export with no role', (_c, e) => ((e.history[0] as { by_role: unknown }).by_role = 7)],
    ['an export with a bad time', (_c, e) => (e.history[0]!.exported_at = '')],
  ]
  it.each(bad)('fails on %s', (_name, change) => {
    expect(check(change)).toThrow(SnapshotError)
  })
})
