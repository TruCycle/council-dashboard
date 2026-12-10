// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { cell } from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Showcase } from '../data/source'
import { standin } from '../test/standin'
import { S02Overview } from './S02Overview'

const load = vi.hoisted(() => vi.fn<() => Promise<unknown>>())
vi.mock('../data/source', () => ({ loadShowcase: load }))

beforeEach(() => {
  load.mockReset()
})
afterEach(cleanup)

/** One ward is suppressed and every other ward is exact, against the exact council count. */
function unsafeListed(): Showcase {
  const data = structuredClone(standin)
  data.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
  ;(data.zones.zones[7] as Showcase['zones']['zones'][number]).measures.listed = cell.suppressed()
  data.zones.unknown_area.listed = cell.zero()
  return data
}

async function zoneCard(data: Showcase) {
  load.mockResolvedValue(data)
  render(
    <MemoryRouter>
      <S02Overview />
    </MemoryRouter>,
  )
  return screen.findByRole('region', { name: 'By zone' })
}

describe('S2 zone table guard', () => {
  it('hides the figures of an unsafe column and says so', async () => {
    const card = await zoneCard(unsafeListed())
    expect(within(card).getByText('Some figures are hidden on this view')).toBeTruthy()
    const table = within(card).getByRole('table', { name: 'By zone' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.length).toBe(7)
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell')
      // Listed: no figure, a link to Zones. Handed over: still a StateCell.
      expect(cells[0]?.querySelector('[data-state]')).toBeNull()
      expect(cells[0]?.textContent).not.toMatch(/\d/)
      expect(within(cells[0] as HTMLElement).getByRole('link', { name: /^Open Zones/ }).getAttribute('href')).toBe('/zones')
      expect(cells[1]?.querySelector('[data-state]')).not.toBeNull()
    }
    expect(table.textContent).not.toContain('50')
  })

  it('hides both columns when both are unsafe', async () => {
    const data = unsafeListed()
    data.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(20)))
    data.zones.unknown_area.handed_over = cell.suppressed()
    const card = await zoneCard(data)
    const table = within(card).getByRole('table', { name: 'By zone' })
    expect(table.querySelector('tbody [data-state]')).toBeNull()
    expect((table.querySelector('tbody') as HTMLElement).textContent).not.toMatch(/\d/)
  })

  it('shows every figure and no notice when the data is safe', async () => {
    const card = await zoneCard(standin)
    expect(within(card).queryByText('Some figures are hidden on this view')).toBeNull()
    expect(card.querySelectorAll('tbody [data-state]').length).toBe(14)
    expect(within(card).queryAllByRole('link', { name: /^Open Zones/ }).length).toBe(1)
  })
})
