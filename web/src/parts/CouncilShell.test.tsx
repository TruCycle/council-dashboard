// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Role } from '@council/contracts'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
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

  it('moves the focus to main when the skip link is used (M4)', () => {
    renderShell()
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    skip.focus()
    fireEvent.click(skip)
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })
})

/** The shell stays on the page through each move, as it does in the app between pages of one route. */
function renderLiveShell(path = '/outcomes') {
  function Back() {
    const navigate = useNavigate()
    return (
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
    )
  }
  return render(
    <MemoryRouter initialEntries={['/', path]} initialIndex={1}>
      <Routes>
        <Route
          path="*"
          element={
            <CouncilShell title="Screen" lead="Lead" council="Sample Borough Council">
              <Link to="/zones">Open Zones</Link>
              <Back />
            </CouncilShell>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CouncilShell small-screen menu after a move (M3, M16)', () => {
  function parts() {
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement
    return { button, panel }
  }
  function expectClosed(why: string) {
    expect(parts().button.getAttribute('aria-expanded'), why).toBe('false')
    expect(parts().panel.classList.contains('hidden'), why).toBe(true)
  }

  it('closes after a click on the link of the current page', () => {
    renderLiveShell('/outcomes')
    fireEvent.click(parts().button)
    fireEvent.click(within(parts().panel).getByRole('link', { name: 'Outcomes' }))
    expectClosed('current page')
  })

  it('closes after a click on each link of the menu panel', () => {
    renderLiveShell('/outcomes')
    const names = within(parts().panel).getAllByRole('link').map((a) => a.textContent ?? '')
    expect(names).toContain('Report a data issue')
    for (const name of names) {
      fireEvent.click(parts().button)
      expect(parts().button.getAttribute('aria-expanded'), name).toBe('true')
      fireEvent.click(within(parts().panel).getByRole('link', { name }))
      expectClosed(name)
    }
  })

  it('closes after a move that does not start in the menu', () => {
    renderLiveShell('/outcomes')
    fireEvent.click(parts().button)
    fireEvent.click(screen.getByRole('link', { name: 'Open Zones' }))
    expectClosed('link in the page')
    fireEvent.click(parts().button)
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expectClosed('history back')
  })
})
