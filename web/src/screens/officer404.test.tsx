// @vitest-environment jsdom
// Review round 3, SF-1: the Worker answers 404 to an officer for
// operations.json. The council screens must still load. The staff routes
// show "Not available", never the error card.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import { resetStaffAccess } from '../data/useShowcase'
import { filePath, serveSnapshot } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import { AppRoutes } from '../App'

let fetchSpy: MockInstance<typeof fetch> | undefined

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  resetStaffAccess()
})

const OFFICER = { [filePath(standin, 'operations.json')]: { status: 404, text: 'Not found' } }

function show(path: string) {
  fetchSpy = serveSnapshot(standin, OFFICER)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('SF-1: an officer gets 404 for operations.json', () => {
  it.each([
    ['/', 'Outcomes this week'],
    ['/outcomes', 'Outcome by item type'],
    ['/outcomes/funnel', 'Week by week'],
  ])('%s loads and shows its figures', async (path, card) => {
    show(path)
    expect(await screen.findByRole('heading', { level: 2, name: card })).toBeTruthy()
    expect(screen.queryByText('The data did not load')).toBeNull()
    expect(document.querySelector('[data-state]')).not.toBeNull()
  })

  it.each(['/staff/operations', '/staff/admin'])('%s shows "Not available", not the error card', async (path) => {
    show(path)
    expect(await screen.findByRole('heading', { level: 1, name: 'Not available' })).toBeTruthy()
    expect(screen.queryByText('The data did not load')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Operations' })).toBeNull()
  })
})
