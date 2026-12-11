// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLink, isAppRoute } from './AppLink'
import { LinkButton } from './LinkButton'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const GOOD = ['/', '/zones', '/exports?content=zones', '/definitions#def-c1', '/outcomes/stayed-with-owner', '/data-issue']

// Review 11 F-1: an address that leaves the site, or that the URL parser turns into `//host`.
const BAD: unknown[] = [
  'https://evil.example/x',
  'http://evil.example',
  '//evil.example/x',
  '/\\evil.example/x',
  '\\\\evil.example',
  '/\t/evil.example/x',
  '/\n/evil.example',
  '/\r/evil.example',
  '/ /evil.example',
  '/a b',
  '/a\\b',
  '/a\u0000b',
  '/a\u007fb',
  '/a\u0085b',
  '/a b',
  'mailto:officer@example.invalid',
  'javascript:void(0)',
  'data:text/html,x',
  'zones',
  '../zones',
  '#def-c1',
  '?q=1',
  '',
  ' /zones',
  { pathname: '/zones' },
  { pathname: '//evil.example' },
  ['/zones'],
  null,
  undefined,
  42,
]

function renderLink(to: unknown) {
  return render(
    <MemoryRouter>
      <AppLink to={to as string}>Go</AppLink>
    </MemoryRouter>,
  )
}

describe('isAppRoute', () => {
  it('passes a same-origin path of the app', () => {
    for (const to of GOOD) expect(isAppRoute(to), to).toBe(true)
  })

  it('refuses any other value', () => {
    for (const to of BAD) expect(isAppRoute(to), JSON.stringify(to)).toBe(false)
  })
})

describe('AppLink', () => {
  it('renders a link to a same-origin path of the app', () => {
    for (const to of GOOD) {
      renderLink(to)
      expect(screen.getByRole('link', { name: 'Go' }).getAttribute('href')).toBe(to)
      cleanup()
    }
  })

  it('passes className and aria-current to the link', () => {
    render(
      <MemoryRouter>
        <AppLink to="/zones" className="x" aria-current="page">
          Zones
        </AppLink>
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: 'Zones' })
    expect(link.className).toBe('x')
    expect(link.getAttribute('aria-current')).toBe('page')
  })

  it('throws a render error for any other value, and renders no link', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const to of BAD) {
      expect(() => renderLink(to), JSON.stringify(to)).toThrow(/AppLink/)
      expect(screen.queryByRole('link')).toBeNull()
      cleanup()
    }
  })

  it('is what LinkButton renders: an outside address throws there too', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() =>
      render(
        <MemoryRouter>
          <LinkButton to="https://evil.example/x">Open</LinkButton>
        </MemoryRouter>,
      ),
    ).toThrow(/AppLink/)
    cleanup()
    render(
      <MemoryRouter>
        <LinkButton to="/exports">Open</LinkButton>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/exports')
  })
})
