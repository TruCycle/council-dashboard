// @vitest-environment jsdom
// Silo KH: S11 Definitions, the definition links of S2, S3 and S4, the staff
// check, S12 Operations and S13 Admin.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import {
  COUNT_LABELS,
  definitionAnchor,
  METRIC_DICTIONARY,
  MIN_ACCOUNTS_FOR_BOARD,
  MIN_COUNCILS_FOR_POSITION,
  SUPPRESSION_K,
  type CountId,
} from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { resetStaffAccess } from '../data/useShowcase'
import { filePath, serveSnapshot, staffOverrides, type Overrides } from '../test/serveSnapshot'
import { standin, standinOperations } from '../test/standin'
import { AppRoutes } from '../App'

let fetchSpy: MockInstance<typeof fetch> | undefined

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
  resetStaffAccess()
})

const OPS = filePath(standin, 'operations.json')
const OFFICER: Overrides = { [OPS]: { status: 404, text: 'Not found' } }

function show(path: string, overrides: Overrides = OFFICER) {
  fetchSpy = serveSnapshot(standin, overrides)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\s+(an?\s+|the\s+)?items?\b/i

function noControls() {
  const main = screen.getByRole('main')
  expect(main.querySelectorAll('input, textarea, select, form, [contenteditable]').length).toBe(0)
  expect(within(main).queryAllByRole('button')).toEqual([])
  expect(main.textContent).not.toMatch(ITEM_ACTION)
}

describe('S11 Definitions', () => {
  it('explains publication states even when the dictionary search has no results', () => {
    show('/definitions')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search metrics' }), { target: { value: 'zz-no-metric' } })
    const states = within(screen.getByRole('region', { name: 'Publication states' }))
    expect(states.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Not captured', 'Suppressed', 'No published snapshot',
    ])
    expect(states.getByText(/do not interpret it as zero/i)).toBeTruthy()
    expect(states.getByText(/could reveal a figure below the threshold/i)).toBeTruthy()
    expect(states.getByText(/last published snapshot stays visible if one is available/i)).toBeTruthy()
  })

  it('filters the index by metric ID and keeps definition anchors available', () => {
    show('/definitions')
    const search = screen.getByRole('searchbox', { name: 'Search metrics' })
    const index = () => within(screen.getByRole('table', { name: 'Metric dictionary' }))
    fireEvent.change(search, { target: { value: ' c3 ' } })
    expect(index().getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([`/definitions#${definitionAnchor('C3')}`])
    expect(document.getElementById(definitionAnchor('C1'))).not.toBeNull()
    fireEvent.change(search, { target: { value: 'zz-no-metric' } })
    expect(screen.queryByRole('table', { name: 'Metric dictionary' })).toBeNull()
    expect(screen.getByText('No matching metrics.', { selector: '[role="status"]' })).toBeTruthy()
    fireEvent.change(search, { target: { value: '' } })
    expect(index().getAllByRole('link')).toHaveLength(METRIC_DICTIONARY.entries.length)
  })

  it('links every metric in the index and focuses the selected definition', async () => {
    show('/definitions')
    const table = within(screen.getByRole('table', { name: 'Metric dictionary' }))
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Metric', 'Meaning', 'Source', 'Known limits'])
    const entry = METRIC_DICTIONARY.entries[0]!
    const firstRow = within(table.getAllByRole('row')[1]!)
    expect(firstRow.getByRole('rowheader').textContent).toContain(entry.label)
    expect(firstRow.getByText(entry.meaning)).toBeTruthy()
    expect(firstRow.getByText(entry.limits[0]!)).toBeTruthy()
    const links = table.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      METRIC_DICTIONARY.entries.map((entry) => `/definitions#${definitionAnchor(entry.id)}`),
    )
    fireEvent.click(links[0]!)
    await waitFor(() => expect(document.activeElement?.id).toBe(definitionAnchor(METRIC_DICTIONARY.entries[0]!.id)))
  })

  it('shows every entry of the dictionary with its anchor, label, meaning, source, capture and limits', async () => {
    show('/definitions')
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Definitions')
    for (const entry of METRIC_DICTIONARY.entries) {
      const block = document.getElementById(definitionAnchor(entry.id))
      expect(block, entry.id).not.toBeNull()
      const box = within(block as HTMLElement)
      expect(box.getByRole('heading', { level: 3 }).textContent, entry.id).toContain(entry.label)
      expect(block?.textContent).toContain(entry.meaning)
      for (const limit of entry.limits) expect(block?.textContent).toContain(limit)
      expect(block?.textContent).toContain(entry.captured_v1 === 'captured' ? 'Captured in method v1' : 'Not captured in method v1')
      expect(block?.textContent).toContain(entry.source === 'council_supplied' ? 'Council upload' : 'TruCycle')
    }
    for (const group of new Set(METRIC_DICTIONARY.entries.map((e) => e.group))) {
      expect(screen.getByRole('heading', { level: 2, name: group })).toBeTruthy()
    }
    const main = screen.getByRole('main')
    expect([...main.querySelectorAll('input, textarea, select, form, [contenteditable]')]).toEqual([
      screen.getByRole('searchbox', { name: 'Search metrics' }),
    ])
    expect(within(main).queryAllByRole('button')).toEqual([])
    expect(main.textContent).not.toMatch(ITEM_ACTION)
  })

  it('reads no data file: the dictionary is in the bundle', async () => {
    show('/definitions')
    await screen.findByRole('heading', { level: 1 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('Definition links of S2, S3 and S4', () => {
  // The counts that each screen shows.
  const SHOWN: [string, string, string, CountId[]][] = [
    ['S2', '/', 'Outcomes this week', ['C1', 'C3', 'C8', 'C4', 'C5', 'C6']],
    ['S3', '/outcomes', 'Outcome by item type', ['C1', 'C3', 'C8', 'C4', 'C5', 'C6']],
    ['S4', '/outcomes/funnel', 'Week by week', ['C1', 'C2', 'C7', 'C3', 'C8', 'C6']],
  ]

  it.each(SHOWN)('%s has a definition link for each count it shows, to an anchor that S11 has', async (_id, path, card, ids) => {
    show(path)
    await screen.findByRole('heading', { level: 2, name: card })
    const hrefs = new Set<string>()
    for (const id of ids) {
      const links = screen.getAllByRole('link', { name: `Definition of ${COUNT_LABELS[id]}` })
      expect(links.length, id).toBeGreaterThan(0)
      for (const link of links) {
        expect(link.getAttribute('href'), id).toBe(`/definitions#${definitionAnchor(id)}`)
        hrefs.add(link.getAttribute('href') ?? '')
      }
    }
    // Every definition link of the screen opens an entry of S11.
    const all = screen.getAllByRole('link').filter((a) => (a.getAttribute('href') ?? '').startsWith('/definitions#'))
    cleanup()
    show('/definitions')
    await screen.findByRole('heading', { level: 1, name: 'Definitions' })
    for (const a of all) {
      const anchor = (a.getAttribute('href') ?? '').split('#')[1] ?? ''
      expect(anchor, a.textContent ?? '').not.toBe('')
      expect(document.getElementById(anchor), anchor).not.toBeNull()
    }
    expect(hrefs.size).toBe(ids.length)
  })

  it('opens S11 at the entry and puts the focus on it', async () => {
    show('/')
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    fireEvent.click(screen.getAllByRole('link', { name: 'Definition of Handed over (recorded)' })[0] as HTMLElement)
    await screen.findByRole('heading', { level: 1, name: 'Definitions' })
    const target = document.getElementById(definitionAnchor('C3')) as HTMLElement
    await vi.waitFor(() => expect(document.activeElement).toBe(target))
    expect(target.getAttribute('tabindex')).toBe('-1')
  })
})

describe('Staff check: the Worker decides', () => {
  it('shows no staff entry to an officer (operations.json is a 404)', async () => {
    show('/')
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchSpy?.mock.calls.map(([i]) => String(i))).toContain(OPS)
    expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
  })

  it('shows the S12 and S13 entries only when operations.json loads', async () => {
    show('/', staffOverrides())
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect((await within(nav).findByRole('link', { name: 'Operations' })).getAttribute('href')).toBe('/staff/operations')
    expect(within(nav).getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/staff/admin')
    // The council menu stays.
    expect(within(nav).getByRole('link', { name: 'Overview' })).toBeTruthy()
  })

  it('shows no staff entry when operations.json is bad or the server fails: an error is never a role', async () => {
    for (const reply of [{ status: 500, text: 'error' }, { body: { builder_run: 'x' } }]) {
      show('/', { [OPS]: reply })
      await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
      cleanup()
      fetchSpy?.mockRestore()
      resetStaffAccess()
    }
  })
})

describe('S12 Operations', () => {
  it('shows the run facts of the snapshot to staff, and no resident data', async () => {
    show('/staff/operations', staffOverrides())
    expect(await screen.findByRole('heading', { level: 2, name: 'Snapshot run' })).toBeTruthy()
    const main = screen.getByRole('main')
    const text = main.textContent ?? ''
    expect(text).toContain(standin.manifest.snapshot_id)
    expect(text).toContain('7 Dec 2026, 05:56')
    expect(text).toContain('7 Dec 2026, 06:00')
    expect(text).toContain('9,412')
    expect(within(main).getByRole('heading', { level: 2, name: 'Events of this council' })).toBeTruthy()
    expect(text).toContain('Sum rule')
    // Isolation results: one row each, a failed test is shown as failed.
    const table = within(main).getByRole('table', { name: 'Isolation tests' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual(
      standinOperations.isolation_tests.map((t) => `${t.id}${t.passed ? 'Passed' : 'Failed'}`),
    )
    // The loop report is not in operations.json of contract 1.2.
    const loop = within(main).getByRole('heading', { level: 2, name: 'Cells hidden by the cross-file loop' }).closest('section')
    expect(loop?.textContent).toContain('Not in the snapshot file')
    // No figure of residents and no ward.
    expect(main.querySelector('[data-state]')).toBeNull()
    for (const z of standin.zones.zones) expect(text).not.toContain(z.name)
    expect(screen.getByText('Staff console')).toBeTruthy()
    noControls()
  })

  it('says so when the snapshot has no isolation results', async () => {
    show('/staff/operations', staffOverrides(standin, { ...standinOperations, isolation_tests: [] }))
    const card = (await screen.findByRole('heading', { level: 2, name: 'Isolation tests' })).closest('section')
    expect(card?.textContent).toContain('No isolation results in this snapshot file')
  })

  it('shows "Not available" to an officer: the Worker answers 404', async () => {
    show('/staff/operations')
    expect(await screen.findByRole('heading', { level: 1, name: 'Not available' })).toBeTruthy()
    expect(screen.queryByText('The data did not load')).toBeNull()
    expect(screen.queryByText('Snapshot run')).toBeNull()
  })

  it.each([
    ['a bad file', { body: { ...standinOperations, builder_run: { ...standinOperations.builder_run, events_read: -4 } } }],
    ['a file with a cell', { body: { ...standinOperations, leak: { state: 'value', value: 12 } } }],
    ['a server error', { status: 500, text: 'error' }],
  ])('shows the load error card for %s, and no figure', async (_what, reply) => {
    show('/staff/operations', { [OPS]: reply })
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
    expect(screen.queryByText('Snapshot run')).toBeNull()
    expect(screen.getByRole('main').textContent).not.toContain('9,412')
  })

  it('loads again on "Try again"', async () => {
    show('/staff/operations', { [OPS]: { status: 500, text: 'error' } })
    const button = await screen.findByRole('button', { name: 'Try again' })
    fetchSpy?.mockRestore()
    fetchSpy = serveSnapshot(standin, staffOverrides())
    fireEvent.click(button)
    expect(await screen.findByRole('heading', { level: 2, name: 'Snapshot run' })).toBeTruthy()
  })
})

describe('S13 Admin', () => {
  it('shows this council, roles without names, thresholds, zones and the gaps, read only', async () => {
    show('/staff/admin', staffOverrides())
    expect(await screen.findByRole('heading', { level: 2, name: 'Council' })).toBeTruthy()
    const main = screen.getByRole('main')
    const card = (name: string) => within(main).getByRole('heading', { level: 2, name }).closest('section') as HTMLElement

    expect(card('Council').textContent).toContain(standin.manifest.council.name)
    expect(within(card('Council')).getAllByRole('row').length).toBe(2)

    const officials = card('Accredited officials')
    expect(officials.textContent).toContain('Council officer')
    expect(officials.textContent).toContain('TruCycle staff')
    expect(officials.textContent).toContain('Not in the showcase data')

    const thresholds = card('Thresholds').textContent ?? ''
    expect(thresholds).toContain(`Suppression threshold (k)${SUPPRESSION_K}`)
    expect(thresholds).toContain(`Councils needed for a council position${MIN_COUNCILS_FOR_POSITION}`)
    expect(thresholds).toContain(`Accounts needed for the accounts board${MIN_ACCOUNTS_FOR_BOARD}`)

    const zones = within(card('Zones')).getByRole('table')
    expect(within(zones).getAllByRole('row').length).toBe(standin.zones.zones.length + 1)
    for (const z of standin.zones.zones) expect(zones.textContent).toContain(z.zone_code)

    expect(card('Change record').textContent).toContain('Not in the showcase data')
    expect(main.querySelector('[data-state]')).toBeNull()
    noControls()
  })

  it('shows "Not available" to an officer', async () => {
    show('/staff/admin')
    expect(await screen.findByRole('heading', { level: 1, name: 'Not available' })).toBeTruthy()
    expect(screen.queryByText('Thresholds')).toBeNull()
  })

  it('shows the load error card when operations.json is bad', async () => {
    show('/staff/admin', { [OPS]: { body: { isolation_tests: [] } } })
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
  })
})
