// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadShowcase } from '../data/source'
import { AppRoutes } from '../App'
import { S01SignIn } from './S01SignIn'
import { S02Overview } from './S02Overview'
import { S03Outcomes } from './S03Outcomes'
import { S04Funnel } from './S04Funnel'
import { S18States } from './S18States'

afterEach(cleanup)

function show(element: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\b/i

const SCREENS: [string, ReactElement, string, string][] = [
  ['S1', <S01SignIn />, 'Sign in', 'This dashboard is read only'],
  ['S2', <S02Overview />, 'Overview', 'Outcomes this week'],
  ['S3', <S03Outcomes />, 'Outcomes', 'Outcome by item type'],
  ['S4', <S04Funnel />, 'Rehome funnel', 'Week by week'],
  ['S18', <S18States />, 'States', 'Cell states in a table'],
]

describe.each(SCREENS)('%s', (_id, element, title, landmarkText) => {
  it('renders one h1, the synthetic data status and the read-only text', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: landmarkText })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([title])
    const statuses = screen.getAllByRole('status').filter((s) => s.textContent?.includes('Synthetic data'))
    expect(statuses.length).toBe(1)
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })

  it('has no control for an item action and no password field (R-23)', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: landmarkText })
    const controls = [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]
    for (const control of controls) expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    expect(document.querySelector('form')).toBeNull()
    expect(document.querySelector('input, select, textarea')).toBeNull()
  })

  it('uses h2 for each card title and has no heading below h2', async () => {
    show(element)
    await screen.findByRole('heading', { level: 2, name: landmarkText })
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0)
    for (const level of [3, 4, 5, 6]) expect(screen.queryAllByRole('heading', { level })).toEqual([])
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
    const listedTile = (await screen.findByRole('heading', { level: 2, name: 'Listed' })).closest('section') as HTMLElement
    expect(within(listedTile).getByText(listed.value.toLocaleString('en-GB'), { selector: '[data-visible]' })).toBeTruthy()
    const handedTile = screen.getByRole('heading', { level: 2, name: 'Handed over (recorded)' }).closest('section') as HTMLElement
    expect(within(handedTile).getByText(String(handedOver.value), { selector: '[data-visible]' })).toBeTruthy()
  })

  it('shows the outcome bar data again as a table', async () => {
    show(<S02Overview />)
    const table = await screen.findByRole('table', { name: 'Outcomes this week' })
    expect(within(table).getByRole('rowheader', { name: 'Still open' })).toBeTruthy()
    expect(within(table).getAllByText('Not captured', { selector: '[data-visible]' }).length).toBe(2)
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
  it('shows suppressed cells with text, never as a number', async () => {
    show(<S03Outcomes />)
    const table = await screen.findByRole('table', { name: 'Outcome by item type' })
    expect(within(table).getAllByText('Suppressed', { selector: '[data-visible]' }).length).toBeGreaterThan(0)
    expect(within(table).getByRole('rowheader', { name: 'All categories' })).toBeTruthy()
  })
})

describe('Routes', () => {
  it('shows a placeholder for a screen of another silo', async () => {
    show(<AppRoutes />, '/zones')
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Zones')
    expect(screen.getByText('This screen is built by another silo')).toBeTruthy()
  })

  it('has no route for an item action', async () => {
    for (const path of ['/items', '/items/new', '/claim', '/collect']) {
      show(<AppRoutes />, path)
      expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Page not found')
      cleanup()
    }
  })
})
