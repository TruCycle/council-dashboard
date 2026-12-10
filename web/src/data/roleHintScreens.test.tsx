// @vitest-environment jsdom
// Review 4 minor 4, through the screens: with the Worker hint "officer", no
// screen requests operations.json (no 404, so no console error). The staff
// routes still show "Not available".
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { snapshotFiles } from '../test/serveSnapshot'
import { standin } from '../test/standin'
import { resetStaffAccess } from './useShowcase'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  resetStaffAccess()
})

function serveOfficer() {
  const files = snapshotFiles(standin)
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    const path = String(input)
    if (!(path in files)) return Promise.resolve(new Response('Not found', { status: 404 }))
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (path === '/data/index.json') headers['x-council-role'] = 'officer'
    return Promise.resolve(new Response(JSON.stringify(files[path]), { status: 200, headers }))
  })
}

describe('minor 4: an officer screen makes no request for operations.json', () => {
  it.each([
    ['/', 'heading', 'Outcomes this week'],
    ['/outcomes', 'heading', 'Outcome by item type'],
    ['/staff/operations', 'h1', 'Not available'],
    ['/staff/admin', 'h1', 'Not available'],
  ])('%s', async (path, kind, name) => {
    const spy = serveOfficer()
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>,
    )
    const level = kind === 'h1' ? 1 : 2
    expect(await screen.findByRole('heading', { level, name })).toBeTruthy()
    expect(screen.queryByText('The data did not load')).toBeNull()
    const urls = spy.mock.calls.map(([input]) => String(input))
    expect(urls.some((u) => u.endsWith('/operations.json'))).toBe(false)
    expect(urls).toContain('/data/index.json')
    // No answer of the fake network was a 404.
    for (const result of spy.mock.results) {
      const response = (await result.value) as Response
      expect(response.status).not.toBe(404)
    }
  })
})
