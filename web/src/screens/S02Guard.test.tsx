// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { cell } from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Showcase } from '../data/source'
import { standin } from '../test/standin'
import { S02Overview } from './S02Overview'
import { S03Outcomes } from './S03Outcomes'
import { S04Funnel } from './S04Funnel'

const load = vi.hoisted(() => vi.fn<() => Promise<unknown>>())
vi.mock('../data/source', () => ({ loadShowcase: load }))

beforeEach(() => {
  load.mockReset()
})
afterEach(cleanup)

/**
 * One ward is suppressed and every other ward is exact, against the exact
 * council count. The unknown area listed 9 (it handed over some items, and
 * contract 1.3 knows handed over <= listed), so ward 7 is 53.
 */
function unsafeListed(): Showcase {
  const data = structuredClone(standin)
  data.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
  ;(data.zones.zones[7] as Showcase['zones']['zones'][number]).measures.listed = cell.suppressed()
  data.zones.unknown_area.listed = cell.value(9)
  return data
}

function showWith(data: Showcase, element = <S02Overview />) {
  load.mockResolvedValue(data)
  render(<MemoryRouter>{element}</MemoryRouter>)
}

async function zoneCard(data: Showcase) {
  showWith(data)
  return screen.findByRole('region', { name: 'By zone' })
}

/** The load error card, with the snapshot id, and no figure of the screen. */
async function expectWithheld() {
  const alert = await screen.findByRole('alert')
  expect(within(alert).getByRole('heading', { name: 'The data did not load' })).toBeTruthy()
  expect(alert.textContent).toContain(standin.manifest.snapshot_id)
  expect(document.querySelector('[data-state]')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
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
    // 8 wards of 15 and a hidden unknown area against C3 + C8 = 143: the unknown area is 23.
    // It listed 29, so the handovers agree with it (ward 7 is then 33).
    data.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(15)))
    data.zones.unknown_area.handed_over = cell.suppressed()
    data.zones.unknown_area.listed = cell.value(29)
    const card = await zoneCard(data)
    const table = within(card).getByRole('table', { name: 'By zone' })
    expect(table.querySelector('tbody [data-state]')).toBeNull()
    expect((table.querySelector('tbody') as HTMLElement).textContent).not.toMatch(/\d/)
  })

  it('hides the Handed over column when the wards and C3 + C8 pin a hidden ward', async () => {
    const data = structuredClone(standin)
    data.zones.zones.forEach((z) => (z.measures.handed_over = cell.value(15)))
    data.zones.unknown_area.handed_over = cell.suppressed()
    // The unknown area listed 29: its 23 handovers agree with it (contract 1.3).
    ;(data.zones.zones[0] as Showcase['zones']['zones'][number]).measures.listed = cell.value(58)
    data.zones.unknown_area.listed = cell.value(29)
    const card = await zoneCard(data)
    expect(within(card).getByText('Some figures are hidden on this view')).toBeTruthy()
    const table = within(card).getByRole('table', { name: 'By zone' })
    for (const row of within(table).getAllByRole('row').slice(1)) {
      const cells = within(row).getAllByRole('cell')
      expect(cells[0]?.querySelector('[data-state]')).not.toBeNull()
      expect(cells[1]?.querySelector('[data-state]')).toBeNull()
    }
    expect(table.textContent).not.toContain('15')
  })

  it('shows every figure and no notice when the data is safe', async () => {
    const card = await zoneCard(standin)
    expect(within(card).queryByText('Some figures are hidden on this view')).toBeNull()
    expect(card.querySelectorAll('tbody [data-state]').length).toBe(14)
    expect(within(card).queryAllByRole('link', { name: /^Open Zones/ }).length).toBe(1)
  })
})

describe('Screen guard on every line of S2, S3 and S4 (review round 2, S1)', () => {
  /** White goods C3 hides Mattresses C3. Shown, it pins Mattresses C3 by the C3 column. */
  function shownComplement(): Showcase {
    const data = structuredClone(standin)
    ;(data.outcomes.rows[1] as Showcase['outcomes']['rows'][number]).outcomes.C3 = cell.value(11)
    return data
  }

  /** The week before: C4 + C5 = 389 - 150 - 64 - 173 = 2. */
  function smallResidualLastWeek(): Showcase {
    const data = structuredClone(standin)
    if (!data.overview.previous_week) throw new Error('The stand-in has a week before')
    data.overview.previous_week.C6 = cell.value(173)
    return data
  }

  /** C8 is hidden in the overview and the outcomes, but the funnel shows it. */
  function shownInFunnel(): Showcase {
    const data = structuredClone(standin)
    data.overview.counts.C8 = cell.suppressed()
    data.outcomes.total.outcomes.C8 = cell.suppressed()
    return data
  }

  it('S3 shows no figure when a shown complement gives away a hidden cell', async () => {
    showWith(shownComplement(), <S03Outcomes />)
    await expectWithheld()
  })

  it('S3 shows its table when the data is safe', async () => {
    showWith(standin, <S03Outcomes />)
    expect(await screen.findByRole('table', { name: 'Outcome by item type' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('S4 shows no figure when the week before gives away a small not-captured residual', async () => {
    showWith(smallResidualLastWeek(), <S04Funnel />)
    await expectWithheld()
  })

  it('S4 shows no figure when a stage shows a count that the overview hides', async () => {
    showWith(shownInFunnel(), <S04Funnel />)
    await expectWithheld()
  })

  it('S2 shows no figure when its outcome counts give away a hidden figure', async () => {
    showWith(shownInFunnel())
    await expectWithheld()
  })

  it('S2 and S4 still show their figures when only S3 is unsafe', async () => {
    showWith(shownComplement())
    expect(await screen.findByRole('region', { name: 'By zone' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
    showWith(shownComplement(), <S04Funnel />)
    expect(await screen.findByRole('table', { name: 'Week by week' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
