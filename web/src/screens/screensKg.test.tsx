// @vitest-environment jsdom
import '../test/leafletJsdom'
import { CHANNEL_LABELS, cell, EXCHANGE_CHANNELS } from '@council/contracts'
import type { Cell } from '@council/contracts'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import { AppRoutes } from '../App'
import { describeCell } from '../parts'
import { WARD_LABEL } from '../parts/ZoneMap'
import { formatWeek } from '../lib/format'
import type { Showcase } from '../data/showcase'
import { filePath, serveSnapshot, type Overrides } from '../test/serveSnapshot'
import { standinBoundary, standinKg } from '../test/standinKg'
import { S05Flows } from './S05Flows'
import { S06StayedWithOwner } from './S06StayedWithOwner'
import { S07Zones } from './S07Zones'
import { S08FlyTipping } from './S08FlyTipping'
import { S16BulkyChain } from './S16BulkyChain'

let fetchSpy: MockInstance<typeof fetch> | undefined

function boundaryPath(data: Showcase): string {
  return `/data/${data.manifest.snapshot_id}/boundary.geojson`
}

function serve(data: Showcase = standinKg, overrides: Overrides = {}) {
  fetchSpy = serveSnapshot(data, { [boundaryPath(data)]: { body: standinBoundary }, ...overrides })
  return fetchSpy
}

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

function show(element: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

function changed(change: (d: Showcase) => void): Showcase {
  const copy = structuredClone(standinKg)
  change(copy)
  return copy
}

const visible = (c: Cell) => describeCell(c).visible
const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw|book)\b/i

const SCREENS: [string, () => ReactElement, string, string, string][] = [
  ['S5', () => <S05Flows />, '/exchange-flows', 'Exchange flows', 'Exchanges by channel'],
  ['S6', () => <S06StayedWithOwner />, '/outcomes/stayed-with-owner', 'Stayed with owner', 'Items that stayed with their owner'],
  ['S7', () => <S07Zones />, '/zones', 'Zones', 'Wards in a table'],
  ['S8', () => <S08FlyTipping />, '/fly-tipping', 'Fly-tipping', 'TruCycle reports by ward'],
  ['S16', () => <S16BulkyChain />, '/bulky-waste-chain', 'Bulky waste chain', 'Chain stages'],
]

describe.each(SCREENS)('%s (common rules)', (_id, element, path, title, cardTitle) => {
  it('renders one h1, the synthetic data status and the read-only text', async () => {
    serve()
    show(element())
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([title])
    expect(screen.getAllByRole('status').filter((s) => s.textContent?.includes('Synthetic data')).length).toBe(1)
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })

  it('has no form, no form control and no control for an item action (R-23)', async () => {
    serve()
    show(element())
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
    for (const control of [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]) {
      expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    }
  })

  it('reads only same-origin files under /data/ with GET, and links to no outside address', async () => {
    const spy = serve()
    show(element())
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    await waitFor(() => expect(spy).toHaveBeenCalled())
    for (const [url, init] of spy.mock.calls) {
      expect(String(url)).toMatch(/^\/data\//)
      expect(init?.method).toBeUndefined()
      expect(init?.body).toBeUndefined()
    }
    for (const a of document.querySelectorAll('a')) expect(a.getAttribute('href') ?? '').toMatch(/^[/#]/)
  })

  it('is the screen of its route in the app, not a placeholder', async () => {
    serve()
    show(<AppRoutes />, path)
    await screen.findByRole('heading', { level: 2, name: cardTitle })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
    expect(screen.queryByText(/is not built yet|Coming/i)).toBeNull()
  })

  it('shows the load error card and no figure when a line of the screen gives away a hidden figure', async () => {
    // C1 hidden in the overview while every outcome is exact, and the chain repeats C1.
    const data = changed((d) => {
      d.overview.counts.C6 = cell.suppressed()
      d.outcomes.total.outcomes.C6 = cell.suppressed()
      d.flows.by_channel[0]!.exchanges = cell.suppressed()
      d.chain.stages[0]!.cell = cell.suppressed()
      d.zones.zones[0]!.measures.flytipping_reports = cell.suppressed()
      d.zones.zones.slice(1).forEach((z) => (z.measures.flytipping_reports = cell.value(5)))
      d.zones.unknown_area.flytipping_reports = cell.zero()
      d.flytipping.reports_by_zone.forEach((r, i) => (r.reports = d.zones.zones[i]!.measures.flytipping_reports))
      d.flytipping.trend.at(-1)!.reports = cell.value(40)
      d.chain.stages[3]!.cell = cell.value(40)
    })
    serve(data)
    show(element())
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('The data did not load')).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: cardTitle })).toBeNull()
  })

  it('shows the load error card when a file of the snapshot is bad', async () => {
    serve(standinKg, { [filePath(standinKg, 'zones.json')]: { body: { layer: 'ward' } } })
    show(element())
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: cardTitle })).toBeNull()
  })
})

describe('S7 Zones', () => {
  async function open() {
    serve()
    const view = show(<S07Zones />)
    await screen.findByRole('heading', { level: 2, name: 'Wards in a table' })
    await waitFor(() => expect(view.container.querySelectorAll('path.tc-ward').length).toBe(standinKg.zones.zones.length))
    return view
  }
  const table = () => screen.getByRole('table', { name: 'Wards in a table' })
  const rowOf = (name: string) => within(table()).getByRole('row', { name: new RegExp(`^${name}\\b`) })

  it('shows every ward and "Area not known" in the table, with the four measures through StateCell', async () => {
    await open()
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('rowheader')[0]?.textContent)).toEqual([
      ...standinKg.zones.zones.map((z) => z.name),
      'Area not known',
    ])
    const cells = [...standinKg.zones.zones.flatMap((z) => Object.values(z.measures)), ...Object.values(standinKg.zones.unknown_area)]
    expect(table().querySelectorAll('[data-state]').length).toBe(cells.length)
    expect(table().querySelectorAll('[data-state="suppressed"]').length).toBe(cells.filter((c) => c.state === 'suppressed').length)
  })

  it('shows each map value in the table, in the row of the same ward and the column of the measure', async () => {
    const { container } = await open()
    const labels = [...container.querySelectorAll(`.${WARD_LABEL}`)]
    expect(labels.length).toBe(standinKg.zones.zones.length)
    for (const label of labels) {
      const zone = standinKg.zones.zones.find((z) => z.zone_code === label.getAttribute('data-zone'))!
      const cellText = rowOf(zone.name).querySelectorAll('td')[0]!.querySelector('[data-visible]')!.textContent
      expect(label.querySelector('.tc-ward-name')?.textContent, zone.name).toBe(zone.name)
      expect(label.querySelector('.tc-ward-value')?.textContent, zone.name).toBe(cellText)
    }
  })

  it('shows "Suppressed" and no number on a suppressed ward, on the map and in the table', async () => {
    const { container } = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Handed over' }))
    const hidden = standinKg.zones.zones.filter((z) => z.measures.handed_over.state === 'suppressed')
    expect(hidden.length).toBeGreaterThan(0)
    for (const zone of hidden) {
      await waitFor(() =>
        expect(container.querySelector(`.${WARD_LABEL}[data-zone="${zone.zone_code}"] .tc-ward-value`)?.textContent).toBe('Suppressed'),
      )
      const label = container.querySelector(`.${WARD_LABEL}[data-zone="${zone.zone_code}"]`)!
      expect(label.querySelector('.tc-ward-name')?.textContent).toBe(zone.name)
      expect(label.querySelector('.tc-ward-value')?.textContent).toBe('Suppressed')
      expect(container.querySelector(`path.tc-ward[data-zone="${zone.zone_code}"]`)?.getAttribute('class')).toMatch(/tc-ward-suppressed/)
      expect(rowOf(zone.name).querySelectorAll('td')[1]!.textContent).not.toMatch(/\d/)
    }
  })

  it('shades the map by the measure that the officer picks', async () => {
    const { container } = await open()
    const group = screen.getByRole('group', { name: 'Measure on the map' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Listed', 'true'],
      ['Handed over', 'false'],
      ['Fly-tipping reports', 'false'],
      ['Recycling point use', 'false'],
    ])
    fireEvent.click(buttons[2]!)
    expect(buttons[2]!.getAttribute('aria-pressed')).toBe('true')
    const zone = standinKg.zones.zones[0]!
    await waitFor(() =>
      expect(container.querySelector(`.${WARD_LABEL}[data-zone="${zone.zone_code}"] .tc-ward-value`)?.textContent).toBe(
        visible(zone.measures.flytipping_reports),
      ),
    )
  })

  it('has a "Table only" switch: a button with aria-pressed that hides the map and keeps the table', async () => {
    const { container } = await open()
    const toggle = screen.getByRole('button', { name: 'Table only' })
    expect(toggle.tagName).toBe('BUTTON')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('.leaflet-container')).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Map of wards' })).toBeNull()
    expect(table()).toBeTruthy()
  })

  it('shows the four measures of a ward in the selected-ward panel, from the table or the map', async () => {
    const { container } = await open()
    const panel = () => screen.getByRole('region', { name: 'Selected ward' })
    expect(within(panel()).getByText(/No ward is selected/)).toBeTruthy()
    const zone = standinKg.zones.zones[1]!
    const button = within(table()).getByRole('button', { name: zone.name })
    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    const terms = within(panel()).getAllByRole('term').map((t) => t.textContent)
    expect(terms).toEqual(['Listed', 'Handed over', 'Fly-tipping reports', 'Recycling point use'])
    const values = within(panel()).getAllByRole('definition').map((d) => d.querySelector('[data-visible]')?.textContent)
    expect(values).toEqual(Object.values(zone.measures).map(visible))
    expect(within(panel()).getByText(zone.name)).toBeTruthy()

    const other = standinKg.zones.zones[4]!
    fireEvent.click(container.querySelector(`path.tc-ward[data-zone="${other.zone_code}"]`)!)
    expect(within(panel()).getByText(other.name)).toBeTruthy()
  })

  it('names the keyboard path: the table', async () => {
    await open()
    expect(screen.getByText('Keyboard and screen reader: use the table. It has the same figures as the map.')).toBeTruthy()
    // The map has no tab stop of its own and is hidden from screen readers.
    const map = document.querySelector('.leaflet-container')!
    expect(map.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(map.querySelectorAll('a, button, [tabindex]:not([tabindex="-1"])').length).toBe(0)
  })

  it('shows a legend of five steps with token classes, and the hatch for "Suppressed"', async () => {
    await open()
    const legend = screen.getByRole('list', { name: 'Map key' })
    const items = within(legend).getAllByRole('listitem')
    expect(items.map((i) => i.querySelector('[data-step]')?.getAttribute('data-step')).filter(Boolean)).toEqual(['1', '2', '3', '4', '5'])
    expect(within(legend).getByText('Suppressed')).toBeTruthy()
  })

  it('shows the load error card in the map card when the boundary file is bad, and keeps the table', async () => {
    serve(standinKg, { [boundaryPath(standinKg)]: { body: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { zone_code: 'a-w01', name: 'x' }, geometry: { type: 'Point', coordinates: [0, 0] } }] } } })
    show(<S07Zones />)
    await screen.findByRole('heading', { level: 2, name: 'Wards in a table' })
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('The data did not load')).toBeTruthy()
    expect(document.querySelector('.leaflet-container')).toBeNull()
    expect(table()).toBeTruthy()
  })
})

describe('S5 Exchange flows', () => {
  async function open() {
    serve()
    show(<S05Flows />)
    await screen.findByRole('heading', { level: 2, name: 'Exchanges by channel' })
  }

  it('shows each channel with its label and its cell', async () => {
    await open()
    const t = screen.getByRole('table', { name: 'Exchanges by channel' })
    const rows = within(t).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual(EXCHANGE_CHANNELS.map((c) => CHANNEL_LABELS[c]))
    expect(rows.map((r) => r.querySelector('[data-visible]')?.textContent)).toEqual(standinKg.flows.by_channel.map((c) => visible(c.exchanges)))
  })

  it('shows the material table through StateCell, with the exact number of suppressed and zero cells', async () => {
    await open()
    const t = screen.getByRole('table', { name: 'Exchanges by material type' })
    const cells = standinKg.flows.by_material.flatMap((m) => [...Object.values(m.by_channel), m.total])
    const body = t.querySelector('tbody')!
    expect(body.querySelectorAll('[data-state]').length).toBe(cells.length)
    for (const state of ['suppressed', 'zero', 'value'] as const) {
      expect(body.querySelectorAll(`[data-state="${state}"]`).length, state).toBe(cells.filter((c) => c.state === state).length)
    }
    expect(within(t).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Material type',
      ...EXCHANGE_CHANNELS.map((c) => CHANNEL_LABELS[c]),
      'All channels',
    ])
  })

  it('shows the frequency: one row for each week, oldest first, with its cell', async () => {
    await open()
    const t = screen.getByRole('table', { name: 'Exchanges by week' })
    const rows = within(t).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual(standinKg.flows.frequency.map((f) => formatWeek(f.week_start)))
    expect(rows.map((r) => r.querySelector('[data-visible]')?.textContent)).toEqual(standinKg.flows.frequency.map((f) => visible(f.exchanges)))
  })

  it('never shows a number that is not a published figure of flows', async () => {
    await open()
    const published = new Set(
      [
        ...standinKg.flows.by_channel.map((c) => c.exchanges),
        ...standinKg.flows.by_material.flatMap((m) => [...Object.values(m.by_channel), m.total]),
        ...standinKg.flows.frequency.map((f) => f.exchanges),
      ].flatMap((c) => (c.state === 'value' ? [c.value] : c.state === 'zero' ? [0] : [])),
    )
    for (const t of screen.getAllByRole('table')) {
      for (const c of t.querySelectorAll('[data-visible]')) {
        const text = c.textContent ?? ''
        if (/\d/.test(text)) expect(published.has(Number(text.replaceAll(',', ''))), text).toBe(true)
      }
    }
  })
})

describe('S8 Fly-tipping', () => {
  async function open(data: Showcase = standinKg) {
    serve(data)
    show(<S08FlyTipping />)
    await screen.findByRole('heading', { level: 2, name: 'TruCycle reports by ward' })
  }

  it('shows the banner "Weekly, not live. Not for dispatch." exactly', async () => {
    await open()
    const note = screen.getByRole('note')
    expect(note.textContent).toBe('Weekly, not live. Not for dispatch.')
  })

  it('labels the council source "Council-supplied, not verified by TruCycle", apart from the TruCycle reports', async () => {
    await open()
    const council = screen.getByRole('region', { name: 'Council clearance' })
    expect(within(council).getByText('Council-supplied, not verified by TruCycle')).toBeTruthy()
    // getByText reads the own text of an element: the badge says "Source: " in a hidden child.
    expect(within(council).getByText('Council upload')).toBeTruthy()
    expect(within(council).queryByText('TruCycle')).toBeNull()
    const trucycle = screen.getByRole('region', { name: 'TruCycle reports by ward' })
    expect(within(trucycle).getByText('TruCycle')).toBeTruthy()
    expect(within(trucycle).queryByText(/Council-supplied/)).toBeNull()
  })

  it('shows each council figure with its unit and upload, as given', async () => {
    await open()
    const council = screen.getByRole('table', { name: 'Council clearance' })
    const rows = within(council).getAllByRole('row').slice(1)
    expect(rows.map((r) => [...r.children].map((c) => c.textContent))).toEqual(
      standinKg.flytipping.clearance!.map((f) => [f.label, `${f.value.toLocaleString('en-GB')} ${f.unit}`, `${f.upload_id}, version ${f.version}`]),
    )
  })

  it('never adds a council figure and a TruCycle figure', async () => {
    await open()
    const trucycle = [
      ...standinKg.flytipping.reports_by_zone.map((r) => r.reports),
      ...standinKg.flytipping.trend.map((t) => t.reports),
      standinKg.zones.unknown_area.flytipping_reports,
    ].flatMap((c) => (c.state === 'value' ? [c.value] : []))
    const council = standinKg.flytipping.clearance!.map((f) => f.value)
    const sums = new Set(trucycle.flatMap((t) => council.map((c) => t + c)))
    const shown = (document.body.textContent ?? '').match(/\d[\d,]*/g)?.map((n) => Number(n.replaceAll(',', ''))) ?? []
    for (const n of shown) expect(sums.has(n) && !trucycle.includes(n) && !council.includes(n), String(n)).toBe(false)
    expect(document.body.textContent).not.toMatch(/combined|in total|altogether/i)
  })

  it('shows every ward and "Area not known", and the weeks of the trend', async () => {
    await open()
    const byWard = screen.getByRole('table', { name: 'TruCycle reports by ward' })
    expect(within(byWard).getAllByRole('row').slice(1).map((r) => r.querySelector('th')?.textContent)).toEqual([
      ...standinKg.flytipping.reports_by_zone.map((r) => r.name),
      'Area not known',
    ])
    const trend = screen.getByRole('table', { name: 'TruCycle reports by week' })
    expect(within(trend).getAllByRole('row').slice(1).map((r) => r.querySelector('[data-visible]')?.textContent)).toEqual(
      standinKg.flytipping.trend.map((t) => visible(t.reports)),
    )
  })

  it('says so when the council uploaded no clearance data', async () => {
    await open(changed((d) => (d.flytipping.clearance = null)))
    const council = screen.getByRole('region', { name: 'Council clearance' })
    expect(within(council).getByText('The council uploaded no clearance data for this week.')).toBeTruthy()
    expect(within(council).queryByRole('table')).toBeNull()
  })
})

describe('S16 Bulky waste chain', () => {
  async function open(data: Showcase = standinKg) {
    serve(data)
    show(<S16BulkyChain />)
    await screen.findByRole('heading', { level: 2, name: 'Chain stages' })
  }

  it('shows each stage with its cell and its source badge, in the order of the data', async () => {
    await open()
    const list = screen.getByRole('list', { name: 'Chain stages' })
    const items = within(list).getAllByRole('listitem')
    expect(
      items.map((i) => [
        i.querySelector('[data-stage-label]')?.textContent,
        i.querySelector('[data-visible]')?.textContent,
        i.querySelector('[data-source]')?.textContent,
      ]),
    ).toEqual(
      standinKg.chain.stages.map((s) => [s.label, visible(s.cell), s.source === 'trucycle' ? 'Source: TruCycle' : 'Source: Council upload']),
    )
  })

  it('shows the behaviour patterns, and a plain empty state when there is none', async () => {
    await open()
    const list = screen.getByRole('list', { name: 'Behaviour patterns' })
    expect(within(list).getAllByRole('listitem').map((i) => i.querySelector('[data-pattern-label]')?.textContent)).toEqual(
      standinKg.chain.patterns.map((p) => p.label),
    )
    cleanup()
    fetchSpy?.mockRestore()
    await open(changed((d) => (d.chain.patterns = [])))
    expect(screen.queryByRole('list', { name: 'Behaviour patterns' })).toBeNull()
    expect(screen.getByText('No behaviour patterns this week.')).toBeTruthy()
  })
})

describe('S6 Stayed with owner', () => {
  it('shows the count as "Not captured" and says why: method v1 does not capture it', async () => {
    serve()
    show(<S06StayedWithOwner />)
    const card = await screen.findByRole('region', { name: 'Items that stayed with their owner' })
    expect(card.querySelector('[data-state]')?.getAttribute('data-state')).toBe('not_captured')
    expect(card.querySelector('[data-visible]')?.textContent).toBe('Not captured')
    expect(within(card).getByText(/Method v1 does not capture it\./)).toBeTruthy()
    expect(card.textContent).not.toMatch(/\d{2,}/)
  })
})
