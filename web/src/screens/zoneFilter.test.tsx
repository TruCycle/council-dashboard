// @vitest-environment jsdom
// Gap 1 of the KQ-03 triage (DEP-339): the zone filter ("All zones") on the
// data screens with a ward breakdown: S2, S7, S8 and S17. The filter uses the
// published ward list only and changes only what is shown. It makes no new
// total. Synthetic data only: the published showcase of the fixtures.
import '../test/leafletJsdom'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { showcase, showcaseBoundary } from '@council/fixtures/showcase'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import type { Showcase } from '../data/source'
import { serveSnapshot } from '../test/serveSnapshot'
import { S02Overview } from './S02Overview'
import { S07Zones } from './S07Zones'
import { S08FlyTipping } from './S08FlyTipping'
import { S17Leaderboard } from './S17Leaderboard'
import { AREA_NOT_KNOWN, ALL_ZONES, zoneOptions } from './zoneFilter'

const data = showcase as Showcase
let fetchSpy: MockInstance<typeof fetch> | undefined

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

function show(element: ReactElement) {
  fetchSpy = serveSnapshot(data, { [`/data/${data.manifest.snapshot_id}/boundary.geojson`]: { body: showcaseBoundary } })
  return render(<MemoryRouter>{element}</MemoryRouter>)
}

/** The names in one column of a table body (the first column by default). */
function rowNames(table: HTMLElement, column = 0): string[] {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.children[column]?.textContent?.trim() ?? '')
}

/** Screen, element, table name, column of the ward name. */
const SCREENS: [string, () => ReactElement, string, number][] = [
  ['S2', () => <S02Overview />, 'By zone', 0],
  ['S7', () => <S07Zones />, 'Wards in a table', 0],
  ['S8', () => <S08FlyTipping />, 'TruCycle reports by ward', 0],
  ['S17', () => <S17Leaderboard />, 'Zones', 1],
]

describe('zoneOptions', () => {
  it('lists "All zones", every published ward in file order, then "Area not known"', () => {
    const options = zoneOptions(data.zones)
    expect(options[0]).toEqual({ value: ALL_ZONES, label: 'All zones' })
    expect(options.slice(1, -1).map((o) => o.label)).toEqual(data.zones.zones.map((z) => z.name))
    expect(options.slice(1, -1).map((o) => o.value)).toEqual(data.zones.zones.map((z) => z.zone_code))
    expect(options.at(-1)).toEqual({ value: AREA_NOT_KNOWN, label: 'Area not known' })
  })
})

describe.each(SCREENS)('%s zone filter', (id, element, tableName, column) => {
  async function table() {
    return screen.findByRole('table', { name: tableName })
  }

  it('shows a labelled "All zones" picker that is a button, not a form control', async () => {
    show(element())
    await table()
    const picker = screen.getByRole('button', { name: /^Zone All zones$/ })
    expect(picker.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
  })

  it('offers the published wards only, and shows one ward with no new total', async () => {
    show(element())
    const before = rowNames(await table(), column)
    const ward = data.zones.zones[7]!
    fireEvent.click(screen.getByRole('button', { name: /^Zone All zones$/ }))
    const list = screen.getByRole('list', { name: 'Zone' })
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(zoneOptions(data.zones).map((o) => o.label))
    fireEvent.click(within(list).getByRole('button', { name: ward.name }))

    const after = await table()
    expect(rowNames(after, column)).toEqual([ward.name])
    // No total row is made from the rows that are shown.
    expect(after.querySelector('tfoot')).toBeNull()
    expect(screen.getByRole('button', { name: `Zone ${ward.name}` }).getAttribute('aria-expanded')).toBe('false')
    if (id !== 'S2') expect(before).toContain(ward.name)

    // Back to every ward.
    fireEvent.click(screen.getByRole('button', { name: `Zone ${ward.name}` }))
    fireEvent.click(within(screen.getByRole('list', { name: 'Zone' })).getByRole('button', { name: 'All zones' }))
    expect(rowNames(await table(), column)).toEqual(before)
  })

  it('closes with Escape and puts the focus back on the picker', async () => {
    show(element())
    await table()
    const picker = screen.getByRole('button', { name: /^Zone All zones$/ })
    fireEvent.click(picker)
    const list = screen.getByRole('list', { name: 'Zone' })
    // The selected option has the focus when the list opens.
    expect(document.activeElement).toBe(within(list).getByRole('button', { name: 'All zones' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(within(list).getByRole('button', { name: data.zones.zones[0]!.name }))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('list', { name: 'Zone' })).toBeNull()
    expect(document.activeElement).toBe(picker)
  })
})

describe('S7 zone filter and "Area not known"', () => {
  it('shows "Area not known" alone when it is picked', async () => {
    show(<S07Zones />)
    await screen.findByRole('table', { name: 'Wards in a table' })
    fireEvent.click(screen.getByRole('button', { name: /^Zone All zones$/ }))
    fireEvent.click(within(screen.getByRole('list', { name: 'Zone' })).getByRole('button', { name: 'Area not known' }))
    expect(rowNames(screen.getByRole('table', { name: 'Wards in a table' }))).toEqual(['Area not known'])
  })
})

describe('KQ-03 gap 3: S7 export link', () => {
  it('links to the S10 export with the zones table picked', async () => {
    show(<S07Zones />)
    await screen.findByRole('table', { name: 'Wards in a table' })
    const link = screen.getByRole('link', { name: 'Export the zones as CSV' })
    expect(link.getAttribute('href')).toBe('/exports?content=zones')
  })
})
