// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, type MockInstance } from 'vitest'
import { serveSnapshot } from '../test/serveSnapshot'
import { AppRoutes } from '../App'
import { DATA_ISSUE_ROUTE } from '../parts'

let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  fetchSpy = serveSnapshot()
})
afterEach(() => {
  cleanup()
  fetchSpy.mockRestore()
})

function show(element: ReactElement, path: string) {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>)
}

describe('Support pages (KD footer routes)', () => {
  it.each([
    [DATA_ISSUE_ROUTE, 'Report a data issue'],
    ['/privacy', 'Privacy notice'],
    ['/accessibility', 'Accessibility'],
  ] as const)('%s is built and loads no snapshot', async (path, title) => {
    show(<AppRoutes />, path)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(title)
    expect(screen.queryByText(/This screen is built by another silo/i)).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('data-issue states that the page does not send anything', async () => {
    show(<AppRoutes />, DATA_ISSUE_ROUTE)
    await screen.findByRole('heading', { level: 1, name: 'Report a data issue' })
    expect(screen.getByRole('heading', { level: 2, name: 'What this page does not do' })).toBeTruthy()
    expect(screen.getByText(/no form and no send button/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /send|submit/i })).toBeNull()
    expect(document.querySelector('form')).toBeNull()
  })

  it('data-issue names a suppressed figure as the app shows it: the word "Suppressed", not a dash (review 7 m-1)', async () => {
    show(<AppRoutes />, DATA_ISSUE_ROUTE)
    await screen.findByRole('heading', { level: 1, name: 'Report a data issue' })
    const note = screen.getByText(/privacy rule, not a data fault/i)
    expect(note.textContent).toMatch(/shown as the word .Suppressed./)
    expect(note.textContent).toMatch(/a dash means that no figure was supplied/i)
    expect(note.textContent).not.toMatch(/suppressed figure \(shown as a dash\)/i)
  })

  it('privacy states that the showcase is synthetic only', async () => {
    show(<AppRoutes />, '/privacy')
    await screen.findByRole('heading', { level: 1, name: 'Privacy notice' })
    expect(screen.getByText(/invented councils, wards and counts/i)).toBeTruthy()
    expect(screen.getByText(/formal resident privacy notice/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Accessibility' }).getAttribute('href')).toBe('/accessibility')
  })

  it('accessibility states axe is a check, not a certificate', async () => {
    show(<AppRoutes />, '/accessibility')
    await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
    expect(screen.getByText(/not a certificate/i)).toBeTruthy()
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: 'Report a data issue' }).getAttribute('href')).toBe(
      DATA_ISSUE_ROUTE,
    )
  })
})
