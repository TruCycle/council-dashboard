// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UPLOAD_DATASETS, UPLOAD_TEMPLATES } from '@council/contracts'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { AppRoutes } from '../App'
import { UPLOADS_ENABLED } from '../flags'
import { withCouncilFiles } from '../test/councilFiles'
import { filePath, serveSnapshot } from '../test/serveSnapshot'
import { COUNCIL_COLUMN } from './S09CouncilData'
import { S09CouncilData } from './S09CouncilData'
import { S10Exports } from './S10Exports'

const data = withCouncilFiles()
let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  fetchSpy = serveSnapshot(data)
})
afterEach(() => {
  cleanup()
  fetchSpy.mockRestore()
  vi.restoreAllMocks()
})

function show(element: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\b/i

/** Reads a Blob in jsdom (it has no Blob.text). */
function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

describe.each([
  ['S9', <S09CouncilData />, 'Council data', 'Side by side'],
  ['S10', <S10Exports />, 'Exports', 'Export this snapshot'],
])('%s', (_id, element, title, cardTitle) => {
  it('renders one h1, the synthetic status, the read-only text and h2 cards only', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([title])
    expect(screen.getAllByRole('status').filter((s) => s.textContent?.includes('Synthetic data')).length).toBe(1)
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
    for (const level of [3, 4, 5, 6]) expect(screen.queryAllByRole('heading', { level })).toEqual([])
  })

  it('has no control for an item action, no form and no field (UPLOADS_ENABLED is false)', async () => {
    expect(UPLOADS_ENABLED).toBe(false)
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    for (const control of [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]) {
      expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    }
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
  })

  it('reads only the snapshot files, and shows the load error card when the file is bad', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    // Only snapshot files of this council. The staff check can add requests, so
    // the test checks the paths, not the number of requests.
    const paths = fetchSpy.mock.calls.map(([input]) => String(input))
    expect(paths.length).toBeGreaterThan(0)
    for (const path of paths) expect(path, path).toMatch(/^\/data\/(index\.json|[a-z0-9-]+\/[a-z-]+\.json)$/)
    cleanup()
    fetchSpy.mockRestore()
    const file = _id === 'S9' ? 'council-data.json' : 'exports.json'
    const broken = _id === 'S9' ? { uploads: [], comparisons: [{ label: 'x', trucycle: { state: 'value', value: 9 }, council: { value: 1 } }] } : { history: [{}] }
    fetchSpy = serveSnapshot(data, { [filePath(data, file)]: { body: broken } })
    show(element)
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: cardTitle })).toBeNull()
  })
})

describe('S9 Council data', () => {
  it('shows the upload rules, and says that uploads are not open while the flag is off', async () => {
    show(<S09CouncilData />)
    const rules = await screen.findByRole('region', { name: 'Upload rules' })
    for (const text of ['1 MB', '5,000 data rows', 'YYYY-MM-DD', 'whole numbers of 0 or more', '=, +, - or @', 'quarantine', 'never added']) {
      expect(rules.textContent, text).toContain(text)
    }
    expect(screen.getByText(/Uploads are not open in the pilot yet/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Send a file' })).toBeNull()
    expect(screen.queryByRole('button', { name: /send/i })).toBeNull()
  })

  it('offers one template download for each dataset, from the same origin', async () => {
    show(<S09CouncilData />)
    const card = await screen.findByRole('region', { name: 'Templates' })
    const links = within(card).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(UPLOAD_DATASETS.map((d) => `/templates/${d}.csv`))
    for (const link of links) expect(link.hasAttribute('download')).toBe(true)
    for (const dataset of UPLOAD_DATASETS) expect(card.textContent).toContain(UPLOAD_TEMPLATES[dataset].join(','))
  })

  it('serves the same template files as the contract (web/public/templates)', () => {
    for (const dataset of UPLOAD_DATASETS) {
      const web = readFileSync(join(process.cwd(), 'web/public/templates', `${dataset}.csv`), 'utf8')
      const contract = readFileSync(join(process.cwd(), 'contracts/templates', `${dataset}.csv`), 'utf8')
      expect(web, dataset).toBe(contract)
    }
  })

  it('shows the upload history with the provenance of each upload', async () => {
    show(<S09CouncilData />)
    const table = await screen.findByRole('table', { name: 'Upload history' })
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['Dataset', 'Period', 'Uploaded by', 'Uploaded at', 'Source system', 'Reported to', 'Version', 'Status', 'Rows'])
    const row = within(table).getAllByRole('row')[1]!
    expect(row.textContent).toContain('Bulky waste collections')
    expect(row.textContent).toContain('Officer')
    expect(row.textContent).toContain('3 Dec 2026, 09:30')
    expect(row.textContent).toContain('Contractor monthly report')
    expect(row.textContent).toContain('Sample Waste Return')
    expect(row.textContent).toContain('Accepted')
    expect(row.textContent).toContain('1 Nov 2026 to 30 Nov 2026')
  })

  it(`labels the council column exactly "${COUNCIL_COLUMN}" and shows the provenance of each council figure`, async () => {
    expect(COUNCIL_COLUMN).toBe('Council-supplied, not verified by TruCycle')
    show(<S09CouncilData />)
    const table = await screen.findByRole('table', { name: /Side by side/ })
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['Measure', 'TruCycle', 'Council-supplied, not verified by TruCycle'])
    const [, first, second] = within(table).getAllByRole('row')
    const council = within(first!).getAllByRole('cell')[1]!
    for (const text of ['2,310 bookings', 'Officer', '3 Dec 2026, 09:30', 'Contractor monthly report', 'Sample Waste Return', 'Version 2', 'Accepted']) {
      expect(council.textContent, text).toContain(text)
    }
    // No council figure: a dash with screen-reader text, not a zero.
    expect(within(second!).getAllByRole('cell')[1]!.textContent).toContain('No figure supplied')
    expect(within(second!).getAllByRole('cell')[0]!.textContent).toContain('Suppressed')
  })

  it('never adds a council figure to a TruCycle count: no sum, no total row, no combined figure', async () => {
    const trucycle = data.councilData.comparisons[0]!.trucycle
    const council = data.councilData.comparisons[0]!.council!
    if (trucycle.state !== 'value') throw new Error('The test data must have a TruCycle value')
    const sum = trucycle.value + council.value
    show(<S09CouncilData />)
    await screen.findByRole('table', { name: /Side by side/ })
    const text = document.body.textContent ?? ''
    expect(text).not.toContain(String(sum))
    expect(text).not.toContain(sum.toLocaleString('en-GB'))
    expect(text).not.toMatch(/\btotal\b/i)
    const table = screen.getByRole('table', { name: /Side by side/ })
    expect(table.querySelector('tfoot')).toBeNull()
  })

  it('shows the load error card, and no figure, when a TruCycle cell of a comparison gives a figure away (review 4 minor 2)', async () => {
    cleanup()
    fetchSpy.mockRestore()
    // C1 of the week is published; the comparison hides it again: the reader has it.
    const leaky = { ...data.councilData, comparisons: [{ label: 'Items listed', trucycle: { state: 'suppressed' }, council: null, figure: 'listed' }] }
    fetchSpy = serveSnapshot(data, { [filePath(data, 'council-data.json')]: { body: leaky } })
    show(<S09CouncilData />)
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
    expect(screen.queryByRole('table', { name: /Side by side/ })).toBeNull()
    expect(document.querySelector('[data-state]')).toBeNull()
  })

  it('has a route and a menu entry', async () => {
    render(
      <MemoryRouter initialEntries={['/council-data']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 2, name: 'Side by side' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Council data' }).some((a) => a.getAttribute('href') === '/council-data')).toBe(true)
  })
})

describe('S10 Exports', () => {
  it('shows the export history from exports.json', async () => {
    show(<S10Exports />)
    const table = await screen.findByRole('table', { name: 'Export history' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Exported at', 'Snapshot', 'File', 'By'])
    const row = within(table).getAllByRole('row')[1]!
    expect(row.textContent).toContain('30 Nov 2026, 14:40')
    expect(row.textContent).toContain('2026-11-23-r1')
    expect(row.textContent).toContain('sample_outcomes.csv')
    expect(row.textContent).toContain('Officer')
  })

  it('makes the CSV in the browser as a Blob download, with no new request', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return 'blob:test'
    }) as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn()
    const clicks: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this)
    })

    show(<S10Exports />)
    const button = await screen.findByRole('button', { name: 'Download CSV' })
    const before = fetchSpy.mock.calls.length
    fireEvent.click(button)
    expect(fetchSpy.mock.calls.length).toBe(before)
    expect(blobs.length).toBe(1)
    expect(blobs[0]!.type).toBe('text/csv;charset=utf-8')
    expect(clicks[0]!.getAttribute('download')).toBe('trucycle-council-snapshot_2026-11-30-r1.csv')
    expect(clicks[0]!.getAttribute('href')).toBe('blob:test')
    const text = await readBlob(blobs[0]!)
    expect(text).toContain('section,line,measure,figure')
    expect(text).toContain('Suppressed')
    expect(text).not.toContain('2310')
    expect(await screen.findByText(/Downloaded trucycle-council-snapshot_2026-11-30-r1\.csv/)).toBeTruthy()
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test'))
  })

  it('has a route and a menu entry', async () => {
    render(
      <MemoryRouter initialEntries={['/exports']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 2, name: 'Export this snapshot' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Exports' }).some((a) => a.getAttribute('href') === '/exports')).toBe(true)
  })
})
