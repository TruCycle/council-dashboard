// @vitest-environment jsdom
// S17 Leaderboard. Synthetic data only: the published showcase of the
// fixtures (council A) and invented changes of it.
import { cleanup, render, screen, within } from '@testing-library/react'
import { cell, MIN_COUNCILS_FOR_POSITION } from '@council/contracts'
import type { Cell, Leaderboard } from '@council/contracts'
import { CANARY, COUNCILS } from '@council/fixtures/councils'
import { showcase, showcaseAccountsBoard } from '@council/fixtures/showcase'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import { AppRoutes } from '../App'
import { ACCOUNTS_BOARD } from '../flags'
import type { Showcase } from '../data/source'
import { filePath, serveSnapshot, snapshotFiles } from '../test/serveSnapshot'
import { ratePercent } from '../parts/RankTable'
import { S17Leaderboard } from './S17Leaderboard'
import s17Source from './S17Leaderboard.tsx?raw'
import rankTableSource from '../parts/RankTable.tsx?raw'

const published = showcase as Showcase
let fetchSpy: MockInstance<typeof fetch> | undefined

function serve(data: Showcase = published, overrides = {}) {
  fetchSpy?.mockRestore()
  fetchSpy = serveSnapshot(data, overrides)
  return fetchSpy
}

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

function show(element: ReactElement = <S17Leaderboard />, path = '/leaderboard') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

function withBoard(change: (b: Leaderboard) => void): Showcase {
  const copy = structuredClone(published)
  change(copy.leaderboard)
  return copy
}

async function ready() {
  return screen.findByRole('heading', { level: 2, name: 'Zones' })
}

function count(cells: Cell[], state: Cell['state']): number {
  return cells.filter((c) => c.state === state).length
}

/** The digit groups of each text node under `root`: "1,574" becomes 1574. */
function numbersIn(root: HTMLElement): number[] {
  const out: number[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const m of (node.textContent ?? '').matchAll(/\d[\d,]*/g)) out.push(Number(m[0].replaceAll(',', '')))
  }
  return out
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw|book)\b/i

describe('S17 Leaderboard: frame and accessibility', () => {
  it('has one h1, h2 card titles and no heading below h2', async () => {
    serve()
    show()
    await ready()
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Leaderboard'])
    const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(h2).toEqual(expect.arrayContaining(['Council position', 'Zones', 'Partner organisations']))
    for (const level of [3, 4, 5, 6]) expect(screen.queryAllByRole('heading', { level })).toEqual([])
  })

  it('gives each table a caption, column headers and row headers', async () => {
    serve()
    show()
    await ready()
    for (const name of ['Zones', 'Partner organisations']) {
      const table = screen.getByRole('table', { name })
      expect(table.querySelector('caption')?.textContent).toBe(name)
      expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
        'Rank',
        name === 'Zones' ? 'Zone' : 'Partner',
        'Listed',
        'Handed over',
        'Handover rate',
      ])
      expect(within(table).getAllByRole('rowheader').length).toBeGreaterThan(0)
      for (const th of table.querySelectorAll('thead th')) expect(th.getAttribute('scope')).toBe('col')
    }
  })

  it('can reach every link and button by keyboard, and moves the focus to the h1 after a route change', async () => {
    serve()
    show(<AppRoutes />, '/')
    await screen.findByRole('heading', { level: 2, name: 'Outcomes this week' })
    const link = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Leaderboard' })
    expect(link.getAttribute('href')).toBe('/leaderboard')
    link.click()
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Leaderboard' })
    expect(document.activeElement).toBe(h1)
    await ready()
    for (const control of [...screen.getAllByRole('link'), ...screen.queryAllByRole('button')]) {
      expect(control.getAttribute('tabindex')).not.toBe('-1')
    }
  })

  it('has no item action, no form and no input (R-23)', async () => {
    serve()
    show()
    await ready()
    for (const control of [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]) {
      expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    }
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
  })

  it('uses design tokens only: no literal colour and no default palette class (R-24)', () => {
    for (const source of [s17Source, rankTableSource]) {
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(source).not.toMatch(/\b(rgba?|hsla?|oklch|color-mix)\(/)
      expect(source).not.toMatch(/\b(text|bg|border|ring|fill|stroke)-(black|white|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)\b/)
      expect(source).not.toMatch(/style=\{/)
      for (const m of source.matchAll(/\b(?:text|bg|border|ring|fill|stroke|decoration)-tc-([\w-]+)/g)) {
        expect(m[1], m[0]).toMatch(/^brand-/)
      }
    }
  })
})

describe('S17 Leaderboard: council position', () => {
  it('shows the position and the quartile only', async () => {
    const position = published.leaderboard.council_position
    if (!position) throw new Error('The showcase must have a position')
    serve()
    show()
    const card = await screen.findByRole('region', { name: 'Council position' })
    expect(within(card).getByText(`${position.position} of ${position.of} councils`)).toBeTruthy()
    expect(within(card).getByText(`Quartile ${position.quartile} of 4`)).toBeTruthy()
    expect(card.querySelector('table')).toBeNull()
  })

  it(`shows a plain note and no number when fewer than ${MIN_COUNCILS_FOR_POSITION} councils take part`, async () => {
    serve(withBoard((b) => (b.council_position = null)))
    show()
    const card = await screen.findByRole('region', { name: 'Council position' })
    expect(within(card).getByText('Shown when 5 or more councils take part')).toBeTruthy()
    expect(within(card).queryByText(/Quartile/)).toBeNull()
    // The only digit is the 5 of the note.
    expect((card.textContent ?? '').match(/\d+/g)).toEqual(['5'])
  })

  it('rejects a position with fewer than 5 councils: the error card and no figure', async () => {
    const data = withBoard((b) => (b.council_position = { position: 1, of: 4, quartile: 1 }))
    serve(published, { [filePath(published, 'leaderboard.json')]: { body: data.leaderboard } })
    show()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'The data did not load' })).toBeTruthy()
    expect(document.querySelector('[data-state]')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('S17 Leaderboard: zones and partners', () => {
  it('ranks the wards of this council in the order of the file, with each cell through StateCell', async () => {
    const rows = published.leaderboard.zones
    serve()
    show()
    await ready()
    const table = screen.getByRole('table', { name: 'Zones' })
    const body = within(table).getAllByRole('row').slice(1)
    expect(body.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(rows.map((r) => r.label))
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(rows.map((r) => String(r.rank)))
    const cells = rows.flatMap((r) => [r.measures.listed, r.measures.handed_over])
    expect(count(cells, 'suppressed')).toBeGreaterThan(0)
    for (const state of ['value', 'suppressed', 'zero', 'no_figure'] as const) {
      const rateNoFigure = state === 'no_figure' ? rows.filter((r) => ratePercent(r.handover_rate) === null).length : 0
      expect(table.querySelectorAll(`[data-state="${state}"]`).length, state).toBe(count(cells, state) + rateNoFigure)
    }
    // Every ward of the board is a ward of zones.json of this council.
    const wards = new Set(published.zones.zones.map((z) => z.name))
    for (const r of rows) expect(wards.has(r.label), r.label).toBe(true)
  })

  it('shows a rate only when both parts are published values', async () => {
    const rows = published.leaderboard.zones
    serve()
    show()
    await ready()
    const table = screen.getByRole('table', { name: 'Zones' })
    const body = within(table).getAllByRole('row').slice(1)
    rows.forEach((r, i) => {
      const rateCell = within(body[i] as HTMLElement).getAllByRole('cell')[3] as HTMLElement
      const both = r.handover_rate.numerator.state === 'value' && r.handover_rate.denominator.state === 'value'
      if (both && r.handover_rate.percent !== null) {
        expect(rateCell.textContent).toBe(`${r.handover_rate.percent}%`)
      } else {
        expect(rateCell.querySelector('[data-state="no_figure"]')).not.toBeNull()
        expect(rateCell.textContent).not.toMatch(/\d/)
      }
    })
    expect(rows.some((r) => r.handover_rate.percent === null)).toBe(true)
  })

  it('ratePercent: no percent when a part is not a published value, even if the file has one', () => {
    const value = cell.value(20)
    expect(ratePercent({ numerator: cell.value(10), denominator: value, percent: 50 })).toBe(50)
    expect(ratePercent({ numerator: cell.suppressed(), denominator: value, percent: 50 })).toBeNull()
    expect(ratePercent({ numerator: cell.value(10), denominator: cell.partialTotal(20), percent: 50 })).toBeNull()
    expect(ratePercent({ numerator: cell.value(10), denominator: cell.noFigure(), percent: 50 })).toBeNull()
    expect(ratePercent({ numerator: cell.value(10), denominator: value, percent: null })).toBeNull()
  })

  it('shows the partner organisations by code name, with no listed count and no rate', async () => {
    const rows = published.leaderboard.partners
    serve()
    show()
    await ready()
    const table = screen.getByRole('table', { name: 'Partner organisations' })
    const body = within(table).getAllByRole('row').slice(1)
    expect(body.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(rows.map((r) => r.label))
    for (const r of rows) expect(r.label).toMatch(/^Partner · [A-Z][a-z]+ [A-Z][a-z]+$/)
    expect(table.querySelectorAll('[data-state="value"]').length).toBe(count(rows.map((r) => r.measures.handed_over), 'value'))
  })

  it('never shows a number that is not in the file, except ranks, position and quartile', async () => {
    const board = published.leaderboard
    const figures = new Set<number>()
    for (const r of [...board.zones, ...board.partners]) {
      for (const c of [r.measures.listed, r.measures.handed_over]) if (c.state === 'value') figures.add(c.value)
      if (r.handover_rate.percent !== null) figures.add(r.handover_rate.percent)
    }
    serve()
    show()
    await ready()
    for (const name of ['Zones', 'Partner organisations']) {
      const table = screen.getByRole('table', { name })
      const shown = [...table.querySelectorAll<HTMLElement>('tbody td')].flatMap(numbersIn)
      expect(shown.length).toBeGreaterThan(name === 'Zones' ? 20 : 4)
      for (const n of shown) expect(figures.has(n), `${n} in ${name}`).toBe(true)
    }
  })

  it('withholds the whole screen when the guard finds a hidden figure', async () => {
    const hidden = published.zones.zones.find((z) => z.measures.listed.state === 'suppressed')
    if (!hidden) throw new Error('The showcase must have a hidden ward')
    const data = withBoard((b) => {
      const r = b.zones.find((z) => z.label === hidden.name)
      if (r) r.measures.listed = cell.value(5)
    })
    serve(data)
    show()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(published.manifest.snapshot_id)
    expect(document.querySelector('[data-state]')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('S17 Leaderboard: accounts board (flag off)', () => {
  it('is off by default', () => {
    expect(ACCOUNTS_BOARD).toBe(false)
  })

  it('shows no accounts board, even when the file has 20 rows and the board is enabled', async () => {
    serve(withBoard((b) => (b.accounts = structuredClone(showcaseAccountsBoard))))
    show()
    await ready()
    expect(screen.queryByRole('heading', { name: /account/i })).toBeNull()
    expect(screen.queryByRole('table', { name: /account/i })).toBeNull()
    for (const r of showcaseAccountsBoard.rows ?? []) expect(document.body.textContent).not.toContain(r.code_name)
  })
})

describe('S17 Leaderboard: tenant isolation', () => {
  const others = COUNCILS.filter((c) => c.id !== published.manifest.council.id)
  const forbidden = [
    CANARY,
    ...others.flatMap((c) => [c.id, c.name, ...c.zones.flatMap((z) => [z.zone_code, z.name]), ...c.partners.flatMap((p) => [p.partner_org_id, p.label])]),
  ]

  it('has a list of names of the other councils to search for', () => {
    expect(others.length).toBe(2)
    expect(forbidden.length).toBeGreaterThan(40)
  })

  it('loads no file that holds a name or id of another council', async () => {
    const spy = serve()
    show()
    await ready()
    const files = snapshotFiles(published)
    const loaded = spy.mock.calls.map(([input]) => String(input))
    // Every council file loads. The index and the staff check can add requests,
    // so the test checks the set of paths, not the number of requests.
    for (const path of Object.keys(files)) expect(loaded, path).toContain(path)
    const allowed = new Set([...Object.keys(files), `/data/${published.manifest.snapshot_id}/operations.json`])
    for (const path of loaded) expect(allowed.has(path), path).toBe(true)
    for (const path of loaded) {
      expect(path).not.toContain(published.manifest.council.id)
      // The staff-only file answers 404 to an officer, so it holds nothing.
      if (path.endsWith('/operations.json')) {
        expect(files[path]).toBeUndefined()
        continue
      }
      const text = JSON.stringify(files[path])
      expect(text, path).toBeDefined()
      for (const name of forbidden) expect(text.includes(name), `${name} in ${path}`).toBe(false)
    }
  })

  it('shows no name of another council, and only the wards of this council', async () => {
    serve()
    show()
    await ready()
    const text = document.body.textContent ?? ''
    for (const name of forbidden) expect(text.includes(name), name).toBe(false)
    const table = screen.getByRole('table', { name: 'Zones' })
    const wards = new Set(published.zones.zones.map((z) => z.name))
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect(wards.has(within(row).getAllByRole('cell')[0]?.textContent ?? '')).toBe(true)
    }
  })
})
