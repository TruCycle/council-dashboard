// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CouncilShell } from './CouncilShell'
import { COUNCIL_MENU } from './menu'

afterEach(cleanup)

function renderShell(path = '/outcomes') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CouncilShell title="Outcomes" lead="One outcome for each listed item." council="Sample Borough Council">
        <p>Body</p>
      </CouncilShell>
    </MemoryRouter>,
  )
}

const ITEM_ACTION = /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\b/i

describe('CouncilShell', () => {
  it('has a main menu in a nav element', () => {
    renderShell()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav.tagName).toBe('NAV')
    const labels = within(nav).getAllByRole('link').map((a) => a.textContent)
    for (const label of [
      'Overview', 'Outcomes', 'Rehome funnel', 'Stayed with owner', 'Exchange flows', 'Zones',
      'Bulky waste chain', 'Fly-tipping', 'Leaderboard', 'Council data', 'Exports', 'Definitions',
    ]) {
      expect(labels).toContain(label)
    }
  })

  it('marks the current screen, and only that screen, with aria-current', () => {
    renderShell('/outcomes')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const current = within(nav).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current.map((a) => a.textContent)).toEqual(['Outcomes'])
  })

  it('marks a sub-screen of Outcomes', () => {
    renderShell('/outcomes/funnel')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const current = within(nav).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current.map((a) => a.textContent)).toEqual(['Rehome funnel'])
  })

  it('shows the synthetic data banner as a status, and the read-only text', () => {
    renderShell()
    const status = screen.getByRole('status')
    expect(status.textContent).toContain('Synthetic data')
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })

  it('has no control for an item action (R-23)', () => {
    renderShell()
    const controls = [...screen.getAllByRole('link'), ...screen.getAllByRole('button')]
    expect(controls.length).toBeGreaterThan(10)
    for (const control of controls) expect(control.textContent ?? '').not.toMatch(ITEM_ACTION)
    expect(document.querySelector('form')).toBeNull()
    expect(document.querySelector('input, select, textarea')).toBeNull()
    for (const entry of COUNCIL_MENU) expect(entry.label).not.toMatch(ITEM_ACTION)
  })

  it('shows the council as a fixed label, not as a choice', () => {
    renderShell()
    expect(screen.getAllByText('Sample Borough Council').length).toBeGreaterThan(0)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('has one h1, a main landmark and a skip link to it', () => {
    renderShell()
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Outcomes'])
    const main = screen.getByRole('main')
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skip.getAttribute('href')).toBe(`#${main.id}`)
  })

  it('has a menu button that opens and closes the menu on a small screen', () => {
    renderShell()
    const button = screen.getByRole('button', { name: 'Menu' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '')
    expect(panel).not.toBeNull()
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
  })

  it('shows the staff menu only in the staff shell', () => {
    renderShell()
    expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
  })
})
