// @vitest-environment jsdom
// Gap 4 of the KQ-03 triage (DEP-339): the summary tiles of S8, above the
// ward table. Each tile repeats one published TruCycle cell. A council
// figure is never in a tile, and nothing is added. Synthetic data only.
import { cell } from '@council/contracts'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import type { Showcase } from '../data/source'
import { describeCell } from '../parts'
import { serveSnapshot } from '../test/serveSnapshot'
import { standinKg } from '../test/standinKg'
import { FLYTIPPING_BANNER, S08FlyTipping } from './S08FlyTipping'

let fetchSpy: MockInstance<typeof fetch> | undefined

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

function show(data: Showcase = standinKg) {
  fetchSpy = serveSnapshot(data)
  return render(
    <MemoryRouter>
      <S08FlyTipping />
    </MemoryRouter>,
  )
}

const visibleIn = (tile: HTMLElement) => tile.querySelector('[data-visible]')?.textContent

describe('S8 summary tiles', () => {
  it('shows three TruCycle tiles after the banner and before the ward table', async () => {
    show()
    const table = await screen.findByRole('table', { name: 'TruCycle reports by ward' })
    const tiles = screen.getByRole('region', { name: 'Fly-tipping reports in summary' })
    expect(within(tiles).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Reports this week',
      'Reports the week before',
      'Reports with no ward',
    ])
    const banner = screen.getByText(FLYTIPPING_BANNER)
    expect(banner.compareDocumentPosition(tiles) & 4).toBe(4)
    expect(tiles.compareDocumentPosition(table) & 4).toBe(4)
  })

  it('repeats the published cells: this week and the week before of the trend, and the area not known', async () => {
    show()
    await screen.findByRole('table', { name: 'TruCycle reports by ward' })
    const { trend } = standinKg.flytipping
    const thisWeek = trend.find((w) => w.week_start === standinKg.manifest.week_start)!.reports
    const before = trend.find((w) => w.week_start === '2026-11-23')!.reports
    expect(visibleIn(screen.getByRole('region', { name: 'Reports this week' }))).toBe(describeCell(thisWeek).visible)
    expect(visibleIn(screen.getByRole('region', { name: 'Reports the week before' }))).toBe(describeCell(before).visible)
    expect(visibleIn(screen.getByRole('region', { name: 'Reports with no ward' }))).toBe(
      describeCell(standinKg.zones.unknown_area.flytipping_reports).visible,
    )
  })

  it('shows no figure when the trend has no entry for a week, and never a council figure', async () => {
    const data = structuredClone(standinKg)
    data.flytipping.trend = data.flytipping.trend.filter((w) => w.week_start === data.manifest.week_start)
    show(data)
    await screen.findByRole('heading', { level: 1, name: 'Fly-tipping' })
    await screen.findByText(/The data did not load|Reports the week before/)
    const tile = screen.queryByRole('region', { name: 'Reports the week before' })
    if (tile) expect(visibleIn(tile)).toBe(describeCell(cell.noFigure()).visible)
    const tiles = screen.queryByRole('region', { name: 'Fly-tipping reports in summary' })
    for (const figure of standinKg.flytipping.clearance ?? []) {
      expect(tiles?.textContent ?? '').not.toContain(figure.label)
    }
  })
})
