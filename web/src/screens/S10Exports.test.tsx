// @vitest-environment jsdom
// Gap 5 of the KQ-03 triage (DEP-339): the snapshot picker and the content
// picker of S10. CSV only. The snapshot picker lists only the snapshots of
// the loaded index. The content picker chooses which published table goes
// into the file. The file is made in the browser. Synthetic data only.
import type { SnapshotIndex } from '@council/contracts'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { Showcase } from '../data/source'
import { formatWeek } from '../lib/format'
import { withCouncilFiles } from '../test/councilFiles'
import { serveSnapshot, snapshotFiles } from '../test/serveSnapshot'
import { S10Exports } from './S10Exports'

const data = withCouncilFiles()
const OLDER = '2026-11-23-r1'
const older: Showcase = structuredClone(data)
older.manifest.snapshot_id = OLDER
older.manifest.week_start = '2026-11-23'

let fetchSpy: MockInstance<typeof fetch>
let blobs: Blob[]
let clicks: HTMLAnchorElement[]

/** Serves an index of two snapshots (newest first) and the files of both. */
function serveTwo() {
  const index = structuredClone(snapshotFiles(data)['/data/index.json']) as SnapshotIndex
  index.snapshots.push({ snapshot_id: OLDER, week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' })
  const overrides: Record<string, { body: unknown }> = { '/data/index.json': { body: index } }
  for (const [path, value] of Object.entries(snapshotFiles(older))) if (path !== '/data/index.json') overrides[path] = { body: value }
  fetchSpy = serveSnapshot(data, overrides)
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

beforeEach(() => {
  blobs = []
  clicks = []
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob)
    return 'blob:test'
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push(this)
  })
})

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  vi.restoreAllMocks()
})

function show(path = '/exports') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <S10Exports />
    </MemoryRouter>,
  )
}

function pick(pickerName: RegExp, listName: string, option: string) {
  fireEvent.click(screen.getByRole('button', { name: pickerName }))
  fireEvent.click(within(screen.getByRole('list', { name: listName })).getByRole('button', { name: option }))
}

const sectionsOf = (text: string) => new Set(text.split('\r\n').slice(1, -1).map((line) => line.split(',')[0]))

describe('S10 snapshot picker', () => {
  it('lists only the snapshots of the loaded index, newest first, and starts on the newest', async () => {
    serveTwo()
    show()
    const picker = await screen.findByRole('button', { name: /^Snapshot / })
    await waitFor(() => {
      fireEvent.click(picker)
      expect(within(screen.getByRole('list', { name: 'Snapshot' })).getAllByRole('button').length).toBe(2)
    })
    const labels = within(screen.getByRole('list', { name: 'Snapshot' }))
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(labels).toEqual([`${formatWeek('2026-11-30')}, revision 1 (newest)`, `${formatWeek('2026-11-23')}, revision 1`])
    expect(picker.textContent).toContain(formatWeek('2026-11-30'))
  })

  it('loads a picked snapshot from /data/ with GET, and writes its file', async () => {
    serveTwo()
    show()
    await screen.findByRole('button', { name: 'Download CSV' })
    await waitFor(() => expect(fetchSpy.mock.calls.filter(([i]) => String(i) === '/data/index.json').length).toBeGreaterThanOrEqual(2))
    await waitFor(() => pick(/^Snapshot /, 'Snapshot', `${formatWeek('2026-11-23')}, revision 1`))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download CSV' }).hasAttribute('disabled')).toBe(false))
    await screen.findByText(new RegExp(`Snapshot ${OLDER}\\.`))
    const paths = fetchSpy.mock.calls.map(([input, init]) => {
      expect(init?.method ?? 'GET').toBe('GET')
      expect(init?.body).toBeUndefined()
      return String(input)
    })
    expect(paths.some((p) => p.startsWith(`/data/${OLDER}/`))).toBe(true)
    for (const p of paths) expect(p).toMatch(/^\/data\/(index\.json|[a-z0-9-]+\/[a-z-]+\.json)$/)

    const before = fetchSpy.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    expect(fetchSpy.mock.calls.length).toBe(before)
    expect(clicks.at(-1)!.getAttribute('download')).toBe(`trucycle-council-snapshot_${OLDER}.csv`)
    expect(await readBlob(blobs.at(-1)!)).toContain(`About this file,Snapshot,,${OLDER}`)
  })

  it('shows an error, and no file, when a picked snapshot does not load', async () => {
    const index = structuredClone(snapshotFiles(data)['/data/index.json']) as SnapshotIndex
    index.snapshots.push({ snapshot_id: OLDER, week_start: '2026-11-23', revision: 1, published_at: '2026-11-30T06:00:00Z' })
    // The files of the older snapshot are not served: 404.
    fetchSpy = serveSnapshot(data, { '/data/index.json': { body: index } })
    show()
    await screen.findByRole('button', { name: 'Download CSV' })
    await waitFor(() => pick(/^Snapshot /, 'Snapshot', `${formatWeek('2026-11-23')}, revision 1`))
    expect(await screen.findByText(/The files of this snapshot did not load/)).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Download CSV' })
    expect(button.hasAttribute('disabled')).toBe(true)
    fireEvent.click(button)
    expect(blobs.length).toBe(0)
  })

  it('offers only the current snapshot when the index has one', async () => {
    fetchSpy = serveSnapshot(data)
    show()
    await screen.findByRole('button', { name: 'Download CSV' })
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Snapshot / }))
      expect(within(screen.getByRole('list', { name: 'Snapshot' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
        `${formatWeek('2026-11-30')}, revision 1 (newest)`,
      ])
    })
  })
})

describe('S10 content picker', () => {
  it('offers all tables or one published table, and writes the chosen one only', async () => {
    fetchSpy = serveSnapshot(data)
    show()
    await screen.findByRole('button', { name: 'Download CSV' })
    expect(screen.getByRole('button', { name: 'Table All tables' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Table All tables' }))
    expect(within(screen.getByRole('list', { name: 'Table' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'All tables',
      'Counts',
      'Outcomes by item type',
      'Zones',
    ])
    fireEvent.click(within(screen.getByRole('list', { name: 'Table' })).getByRole('button', { name: 'Outcomes by item type' }))
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    expect(clicks.at(-1)!.getAttribute('download')).toBe('trucycle-council-snapshot_2026-11-30-r1_outcomes.csv')
    expect(sectionsOf(await readBlob(blobs.at(-1)!))).toEqual(new Set(['About this file', 'Outcomes by item type']))
  })

  it('starts on the zones table from the S7 link (?content=zones)', async () => {
    fetchSpy = serveSnapshot(data)
    show('/exports?content=zones')
    await screen.findByRole('button', { name: 'Download CSV' })
    expect(screen.getByRole('button', { name: 'Table Zones' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    expect(sectionsOf(await readBlob(blobs.at(-1)!))).toEqual(new Set(['About this file', 'Zones']))
  })

  it('ignores an unknown content value in the address', async () => {
    fetchSpy = serveSnapshot(data)
    show('/exports?content=operations')
    await screen.findByRole('button', { name: 'Download CSV' })
    expect(screen.getByRole('button', { name: 'Table All tables' })).toBeTruthy()
  })

  it('has no form and no form control', async () => {
    fetchSpy = serveSnapshot(data)
    show()
    await screen.findByRole('button', { name: 'Download CSV' })
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
  })
})
