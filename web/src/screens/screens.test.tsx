// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Cell } from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { sharePercent } from '../data/outcomeParts'
import { loadShowcase } from '../data/source'
import { filePath, serveSnapshot } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import { AppRoutes, BUILT_ROUTES } from '../App'
import { COUNCIL_MENU, DATA_ISSUE_ROUTE, flatMenu } from '../parts'
import { S01SignIn } from './S01SignIn'
import { S02Overview } from './S02Overview'
import { S03Outcomes } from './S03Outcomes'
import { S04Funnel } from './S04Funnel'
import { S18States } from './S18States'

let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  // The stand-in snapshot is served as the files of /data/, in place of the network.
  fetchSpy = serveSnapshot()
})
afterEach(() => {
  cleanup()
  fetchSpy.mockRestore()
})

function show(element: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\b/i

/** The digit groups of each text node under `root`: "1,574" becomes 1574. */
function numbersIn(root: HTMLElement): number[] {
  const out: number[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const m of (node.textContent ?? '').matchAll(/\d[\d,]*/g)) out.push(Number(m[0].replaceAll(',', '')))
  }
  return out
}

function values(cells: Cell[]): number[] {
  return cells.flatMap((c) => (c.state === 'value' ? [c.value] : c.state === 'zero' ? [0] : []))
}

function count(cells: Cell[], state: Cell['state']): number {
  return cells.filter((c) => c.state === state).length
}

const SCREENS: [string, ReactElement, string, string][] = [
  ['S1', <S01SignIn />, 'Sign in', 'This dashboard is read only'],
  ['S2', <S02Overview />, 'Overview', 'Outcomes this week'],
  ['S3', <S03Outcomes />, 'Outcomes', 'Outcome by item type'],
  ['S4', <S04Funnel />, 'Rehome funnel', 'Week by week'],
  ['S18', <S18States />, 'States', 'Cell states in a table'],
]

describe.each(SCREENS)('%s', (_id, element, title, cardTitle) => {
  it('renders one h1, the synthetic data status and the read-only text', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([title])
    const statuses = screen.getAllByRole('status').filter((s) => s.textContent?.includes('Synthetic data'))
    expect(statuses.length).toBe(1)
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })

  it('has no control for an item action and no password field (R-23)', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    const controls = [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]
    expect(controls.length).toBeGreaterThan(0)
    for (const control of controls) expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    expect(document.querySelector('form')).toBeNull()
    expect(document.querySelector('input, select, textarea')).toBeNull()
  })

  it('uses h2 for each card title and has no heading below h2', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    for (const level of [3, 4, 5, 6]) expect(screen.queryAllByRole('heading', { level })).toEqual([])
  })

  it('only reads same-origin files under /data/: GET, no body', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    // S1 is a static page: it reads nothing. Each other screen reads the index and the 11 council files.
    expect(fetchSpy.mock.calls.filter(([i]) => !String(i).endsWith('/operations.json') && String(i) !== '/data/index.json').length).toBe(_id === 'S1' ? 0 : 11)
    for (const [input, init] of fetchSpy.mock.calls) {
      expect(String(input)).toMatch(/^\/data\//)
      expect(init?.method ?? 'GET').toBe('GET')
      expect(init?.body).toBeUndefined()
      expect(init?.credentials).toBe('same-origin')
    }
  })

  it('has no link to an outside address', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    for (const link of screen.queryAllByRole('link')) expect(link.getAttribute('href') ?? '').toMatch(/^[/#]/)
  })
})

describe('S2 Overview', () => {
  it('shows the two primary counts with the values of the data source', async () => {
    const data = await loadShowcase()
    const listed = data.overview.counts.C1
    const handedOver = data.overview.counts.C3
    if (listed.state !== 'value' || handedOver.state !== 'value') throw new Error('The stand-in must have values')
    expect(listed.value).toBe(412)

    show(<S02Overview />)
    const listedTile = await screen.findByRole('region', { name: 'Listed' })
    expect(within(listedTile).getByText(listed.value.toLocaleString('en-GB'), { selector: '[data-visible]' })).toBeTruthy()
    const handedTile = screen.getByRole('region', { name: 'Handed over (recorded)' })
    expect(within(handedTile).getByText(String(handedOver.value), { selector: '[data-visible]' })).toBeTruthy()
  })

  it('never shows a number that is not in the data', async () => {
    const data = await loadShowcase()
    const { counts } = data.overview
    const shown = [...data.zones.zones.slice(0, 6).map((z) => z.measures), data.zones.unknown_area]
    const published = new Set<number>([
      ...values(Object.values(counts)),
      ...values(shown.flatMap((m) => [m.listed, m.handed_over])),
      ...values(data.flytipping.trend.map((t) => t.reports)),
    ])
    const shares = new Set<number>(
      Object.values(counts).flatMap((c) => {
        const share = sharePercent(c, counts.C1)
        return share === null ? [] : [share]
      }),
    )

    show(<S02Overview />)
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    const cards = [
      screen.getByRole('region', { name: 'Listed' }),
      screen.getByRole('region', { name: 'Handed over (recorded)' }),
      screen.getByRole('region', { name: 'Fly-tipping reports' }),
      screen.getByRole('region', { name: /^Where the/ }),
      screen.getByRole('region', { name: 'Outcomes this week' }),
      screen.getByRole('region', { name: 'By zone' }),
    ]
    const numbers = cards.flatMap(numbersIn)
    expect(numbers.length).toBeGreaterThan(20)
    for (const n of numbers) {
      expect(published.has(n) || shares.has(n), `${n} is not a published figure or a share`).toBe(true)
    }
  })

  it('does not work out the rest of the listed items', async () => {
    show(<S02Overview />)
    const card = await screen.findByRole('region', { name: /^Where the/ })
    expect(within(card).getByText('Not captured or not shown')).toBeTruthy()
    expect(document.body.textContent).not.toContain('add up to')
    expect(screen.queryByText('Outcome not captured')).toBeNull()
  })

  it('shows the outcome bar data again as a table, with one row for each outcome', async () => {
    const data = await loadShowcase()
    show(<S02Overview />)
    const table = await screen.findByRole('table', { name: 'Outcomes this week' })
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
      'Handed over (recorded)',
      'Handed over via partner route',
      'Referred to council service',
      'Stayed with owner',
      'Still open',
      'Listed',
    ])
    const outcomes = [data.overview.counts.C3, data.overview.counts.C8, data.overview.counts.C4, data.overview.counts.C5, data.overview.counts.C6]
    expect(within(table).queryAllByText('Not captured', { selector: '[data-visible]' }).length).toBe(count(outcomes, 'not_captured'))
    expect(count(outcomes, 'not_captured')).toBe(2)
  })

  it('shows the TruCycle report count only in the fly-tipping tile: no council figure', async () => {
    const data = await loadShowcase()
    const cleared = data.flytipping.clearance?.[0]
    if (!cleared) throw new Error('The stand-in must have a clearance figure, so that this test tests something')
    show(<S02Overview />)
    const tile = await screen.findByRole('region', { name: 'Fly-tipping reports' })
    expect(numbersIn(tile)).toEqual([31, 31])
    expect(tile.textContent).not.toMatch(/clear|upload/i)
    expect(within(tile).getByRole('link', { name: 'Open fly-tipping' }).getAttribute('href')).toBe('/fly-tipping')
  })

  it('shows at most six wards and the row "Area not known" in the zone table', async () => {
    const data = await loadShowcase()
    expect(data.zones.zones.length).toBeGreaterThan(6)
    show(<S02Overview />)
    const table = await screen.findByRole('table', { name: 'By zone' })
    const names = within(table).getAllByRole('rowheader').map((h) => h.textContent)
    expect(names).toEqual([...data.zones.zones.slice(0, 6).map((z) => z.name), 'Area not known'])

    const card = screen.getByRole('region', { name: 'By zone' })
    expect(within(card).getByRole('link', { name: 'Open Zones for all wards' }).getAttribute('href')).toBe('/zones')
    expect(within(card).queryByText('Some figures are hidden on this view')).toBeNull()
  })

  it('shows each zone figure through StateCell, with the exact count of suppressed cells', async () => {
    const data = await loadShowcase()
    const shown = [...data.zones.zones.slice(0, 6).map((z) => z.measures), data.zones.unknown_area]
    const cells = shown.flatMap((m) => [m.listed, m.handed_over])
    // The data has a hidden figure here, so the count below tests something.
    expect(count(cells, 'suppressed')).toBeGreaterThan(0)
    show(<S02Overview />)
    const table = await screen.findByRole('table', { name: 'By zone' })
    expect(table.querySelectorAll('tbody [data-state]').length).toBe(cells.length)
    expect(table.querySelectorAll('[data-state="suppressed"]').length).toBe(count(cells, 'suppressed'))
    expect(table.querySelectorAll('[data-state="zero"]').length).toBe(count(cells, 'zero'))
  })

  it('shows the scope line with the council as a label', async () => {
    show(<S02Overview />)
    const scope = await screen.findByRole('group', { name: 'Scope' })
    expect(within(scope).getByText('Sample Borough Council')).toBeTruthy()
    expect(within(scope).getByText(/Week 30 Nov to 6 Dec 2026/)).toBeTruthy()
    expect(within(scope).getByText(/Snapshot published 7 Dec 2026, 06:00/)).toBeTruthy()
    expect(within(scope).getByText(/Next snapshot 14 Dec/)).toBeTruthy()
  })
})

describe('S3 Outcomes', () => {
  it('shows the exact number of suppressed, not captured and zero cells of the data', async () => {
    const data = await loadShowcase()
    const rows = [...data.outcomes.rows, data.outcomes.total]
    const cells = rows.flatMap((r) => [r.listed, ...Object.values(r.outcomes)])
    expect(count(cells, 'suppressed')).toBeGreaterThan(1)

    show(<S03Outcomes />)
    const table = await screen.findByRole('table', { name: 'Outcome by item type' })
    expect(table.querySelectorAll('[data-state]').length).toBe(cells.length)
    for (const state of ['suppressed', 'not_captured', 'zero', 'value'] as const) {
      expect(table.querySelectorAll(`[data-state="${state}"]`).length, state).toBe(count(cells, state))
    }
    expect(within(table).getByRole('rowheader', { name: 'All categories' })).toBeTruthy()
  })

  it('never shows a number that is not in the data', async () => {
    const data = await loadShowcase()
    const rows = [...data.outcomes.rows, data.outcomes.total]
    const published = new Set(values(rows.flatMap((r) => [r.listed, ...Object.values(r.outcomes)])))
    show(<S03Outcomes />)
    const table = await screen.findByRole('table', { name: 'Outcome by item type' })
    for (const n of numbersIn(table)) expect(published.has(n), `${n} is not a published figure`).toBe(true)
  })

  it('filters the rows by item type and keeps the total row', async () => {
    const data = await loadShowcase()
    const all = data.outcomes.rows.map((r) => r.category)
    const pick = all[1] as string
    show(<S03Outcomes />)
    const table = await screen.findByRole('table', { name: 'Outcome by item type' })
    const names = () => within(table).getAllByRole('rowheader').map((h) => h.textContent)
    const group = screen.getByRole('group', { name: 'Item type' })
    const allChip = within(group).getByRole('button', { name: 'All item types' })
    const chip = within(group).getByRole('button', { name: pick })

    expect(names()).toEqual([...all, 'All categories'])
    expect(allChip.getAttribute('aria-pressed')).toBe('true')
    expect(chip.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(chip)
    expect(names()).toEqual([pick, 'All categories'])
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    expect(allChip.getAttribute('aria-pressed')).toBe('false')
    expect(within(group).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').length).toBe(1)

    fireEvent.click(allChip)
    expect(names()).toEqual([...all, 'All categories'])
  })
})

describe('S4 Rehome funnel', () => {
  it('shows one stage for each stage of the data, and only published figures and shares', async () => {
    const data = await loadShowcase()
    const listed = data.overview.counts.C1
    const weeks = [data.overview.counts, ...(data.overview.previous_week ? [data.overview.previous_week] : [])]
    const published = new Set([
      ...values(data.funnel.stages.map((s) => s.cell)),
      ...values(weeks.flatMap((w) => Object.values(w))),
    ])
    const shares = new Set(data.funnel.stages.flatMap((s) => sharePercent(s.cell, listed) ?? []))
    show(<S04Funnel />)
    const stages = await screen.findByRole('region', { name: 'Stages' })
    expect(within(stages).getAllByRole('listitem').length).toBe(data.funnel.stages.length)
    const table = screen.getByRole('table', { name: 'Week by week' })
    const figures = [...table.querySelectorAll<HTMLElement>('tbody td')].flatMap(numbersIn)
    expect(figures.length).toBeGreaterThan(8)
    for (const n of [...numbersIn(stages.querySelector('ol') as HTMLElement), ...figures]) {
      expect(published.has(n) || shares.has(n), `${n} is not a published figure or a share`).toBe(true)
    }
  })
})

describe('S18 States', () => {
  it('shows one row for each cell state, with the wording of StateCell', async () => {
    show(<S18States />)
    const table = await screen.findByRole('table', { name: 'Cell states in a table' })
    expect(within(table).getAllByRole('rowheader').length).toBe(6)
    // Each wording is there two times: as the screen-reader text of the sample cell, and as visible text.
    expect(within(table).getAllByText('At least 22. One or more parts are suppressed.').length).toBe(2)
    expect(within(table).getAllByText('Suppressed to protect a small group').length).toBe(2)
    expect(within(table).getAllByText('No figure supplied').length).toBe(2)
  })
})

describe('Routes', () => {
  it('has a built screen for every entry of the council menu', () => {
    // Silos KD, KE, KF, KG and KH have built every council screen. A menu
    // entry without a screen would fall back to the placeholder.
    for (const entry of flatMenu(COUNCIL_MENU)) expect(BUILT_ROUTES, entry.to).toContain(entry.to)
  })

  it('has no route for an item action', async () => {
    for (const path of ['/items', '/items/new', '/claim', '/collect']) {
      show(<AppRoutes />, path)
      expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Page not found')
      cleanup()
    }
  })

  it('shows "Not available" on a staff route to a council officer, with the officer menu', async () => {
    for (const path of ['/staff/operations', '/staff/admin']) {
      show(<AppRoutes />, path)
      // S12 and S13 ask the Worker first; the officer stand-in answers 404.
      expect((await screen.findByRole('heading', { level: 1, name: 'Not available' })).textContent).toBe('Not available')
      expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
      expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
      expect(screen.getByRole('link', { name: 'Overview' })).toBeTruthy()
      expect(screen.queryByText('Staff console')).toBeNull()
      cleanup()
    }
  })

  it('moves the focus to the h1 of the new screen after a route change', async () => {
    show(<AppRoutes />, '/')
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    expect(document.activeElement).toBe(document.body)

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Outcomes' }))
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Outcomes' })
    expect(h1.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(h1)

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Rehome funnel' }))
    const next = await screen.findByRole('heading', { level: 1, name: 'Rehome funnel' })
    expect(document.activeElement).toBe(next)
  })

  it('gives the two links of the sign-in page a 44 px target without a layout shift', () => {
    show(<S01SignIn />)
    for (const name of ['Privacy notice', 'Accessibility']) {
      const cls = screen.getByRole('link', { name }).className
      expect(cls).toContain('py-3')
      expect(cls).toContain('-my-3')
      expect(cls).toContain('inline-block')
    }
  })
})

describe('A rejected file (review round 2, B2)', () => {
  const BAD: [string, string, (d: Record<string, unknown>) => void][] = [
    ['value 3 in C3', 'overview.json', (o) => ((o.counts as Record<string, unknown>).C3 = { state: 'value', value: 3 })],
    ['value 0 with state value', 'overview.json', (o) => ((o.counts as Record<string, unknown>).C1 = { state: 'value', value: 0 })],
    [
      'partial total at least 2',
      'outcomes.json',
      (o) => ((o.total as { listed: unknown }).listed = { state: 'partial_total', at_least: 2 }),
    ],
    ['suppression_k 1 in the manifest', 'manifest.json', (o) => (o.suppression_k = 1)],
  ]

  it.each(BAD)('shows the error card and no figure: %s', async (_name, file, change) => {
    const body = structuredClone(standin[file === 'manifest.json' ? 'manifest' : file === 'overview.json' ? 'overview' : 'outcomes']) as unknown as Record<string, unknown>
    change(body)
    fetchSpy.mockRestore()
    fetchSpy = serveSnapshot(standin, { [filePath(standin, file as 'overview.json')]: { body } })
    show(<S02Overview />)
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
    expect(document.querySelector('[data-state]')).toBeNull()
    expect(screen.getByRole('main').textContent).not.toMatch(/\d/)
  })
})

describe('Load error card (review round 2, S7)', () => {
  it('is an alert, and after "Try again" the focus is on the h1, not on the body', async () => {
    fetchSpy.mockRestore()
    fetchSpy = serveSnapshot(standin, { '/data/index.json': { status: 500, text: 'error' } })
    show(<S03Outcomes />)
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()

    fetchSpy.mockRestore()
    fetchSpy = serveSnapshot()
    const button = within(alert).getByRole('button', { name: 'Try again' })
    button.focus()
    fireEvent.click(button)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Outcomes' })
    await vi.waitFor(() => expect(document.activeElement).toBe(h1))
    await screen.findByRole('heading', { level: 2, name: 'Outcome by item type' })
    expect(document.activeElement).toBe(h1)
    expect(document.activeElement).not.toBe(document.body)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the focus off the body when the second load fails also', async () => {
    fetchSpy.mockRestore()
    fetchSpy = serveSnapshot(standin, { '/data/index.json': { status: 500, text: 'error' } })
    show(<S03Outcomes />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await screen.findByRole('alert')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Outcomes' }))
  })

  it('is not an alert in the S18 sample of states', async () => {
    show(<S18States />)
    await screen.findByRole('heading', { level: 2, name: 'The data did not load' })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Pages with no data (review round 2, M5)', () => {
  const STATIC = [
    ...flatMenu(COUNCIL_MENU)
      .filter((e) => !BUILT_ROUTES.includes(e.to))
      .map((e) => e.to),
    DATA_ISSUE_ROUTE,
    '/privacy',
    '/accessibility',
    '/no-such-page',
    '/sign-in',
  ]

  it.each(STATIC)('%s makes no data request', async (path) => {
    show(<AppRoutes />, path)
    await screen.findByRole('heading', { level: 1 })
    // Give a load the time to start, if one were started.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a built support page still shows the shell, the banner and the menu', async () => {
    show(<AppRoutes />, '/privacy')
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Privacy notice')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('Synthetic data'))).toBe(true)
    expect(screen.queryByText(/^Loading/)).toBeNull()
    expect(screen.queryByText(/This screen is built by another silo/i)).toBeNull()
  })
})

describe('Small-screen menu in the app (review round 2, M3 and M16)', () => {
  function menuParts() {
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
    return { button, panel }
  }

  it('closes after a click on the link of the current page', async () => {
    show(<AppRoutes />, '/outcomes')
    await screen.findByRole('heading', { level: 2, name: 'Outcome by item type' })
    fireEvent.click(menuParts().button)
    expect(menuParts().button.getAttribute('aria-expanded')).toBe('true')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    fireEvent.click(within(nav).getByRole('link', { name: 'Outcomes' }))
    expect(menuParts().button.getAttribute('aria-expanded')).toBe('false')
    expect(menuParts().panel.classList.contains('hidden')).toBe(true)
  })

  it('closes after a click on any link of the menu panel', async () => {
    show(<AppRoutes />, '/zones')
    await screen.findByRole('heading', { level: 1, name: 'Zones' })
    const names = within(menuParts().panel).getAllByRole('link').map((a) => a.textContent ?? '')
    expect(names.length).toBeGreaterThan(10)
    for (const name of names) {
      fireEvent.click(menuParts().button)
      expect(menuParts().button.getAttribute('aria-expanded'), name).toBe('true')
      fireEvent.click(within(menuParts().panel).getByRole('link', { name }))
      await vi.waitFor(() => expect(menuParts().button.getAttribute('aria-expanded'), name).toBe('false'))
      expect(menuParts().panel.classList.contains('hidden'), name).toBe(true)
    }
  })
})
