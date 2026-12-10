// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Role } from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CouncilShell } from './CouncilShell'
import { COUNCIL_MENU } from './menu'

afterEach(cleanup)

function renderShell(path = '/outcomes', role?: Role) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CouncilShell title="Outcomes" lead="One outcome for each listed item." council="Sample Borough Council" role={role}>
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

  it('has a menu button that shows the menu after one click and hides it after the second', () => {
    renderShell()
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
    expect(panel).not.toBeNull()
    expect(within(panel).getByRole('navigation', { name: 'Main' })).toBeTruthy()

    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(panel.classList.contains('hidden')).toBe(true)

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(panel.classList.contains('hidden')).toBe(false)
    expect(panel.classList.contains('flex')).toBe(true)

    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(panel.classList.contains('hidden')).toBe(true)
  })

  it('closes the open menu on Escape and puts the focus on the menu button', () => {
    renderShell()
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
    fireEvent.click(button)
    expect(panel.classList.contains('hidden')).toBe(false)
    fireEvent.keyDown(within(panel).getAllByRole('link')[0] as HTMLElement, { key: 'Escape' })
    expect(panel.classList.contains('hidden')).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  it('keeps the menu on a wide screen whatever the button state is', () => {
    renderShell()
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
    expect(panel.classList.contains('lg:flex')).toBe(true)
    expect(button.classList.contains('lg:hidden')).toBe(true)
  })

  it('shows the officer menu by default: no staff entry', () => {
    renderShell()
    expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
    expect(screen.getByText('Council dashboard')).toBeTruthy()
    expect(screen.getByText('Council officer')).toBeTruthy()
  })

  it('shows the staff menu, and only the staff menu, for the staff role', () => {
    renderShell('/staff/operations', 'staff')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Operations', 'Admin'])
    expect(within(nav).getByRole('link', { name: 'Operations' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('Staff console')).toBeTruthy()
    expect(screen.getByText('TruCycle staff')).toBeTruthy()
    expect(screen.queryByText('Council officer')).toBeNull()
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })

  it('does not take the focus on the first page', () => {
    renderShell()
    expect(document.activeElement).toBe(document.body)
  })
})
