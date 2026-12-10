// @vitest-environment jsdom
// S17 accounts board with the build flag ON. The flag is off in the app
// (owner decision D-35 is open). Synthetic code names only.
import { cleanup, render, screen, within } from '@testing-library/react'
import { ACCOUNT_BANDS, MIN_ACCOUNTS_FOR_BOARD } from '@council/contracts'
import type { Leaderboard } from '@council/contracts'
import { showcase, showcaseAccountsBoard } from '@council/fixtures/showcase'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { Showcase } from '../data/source'
import { filePath, serveSnapshot } from '../test/serveSnapshot'
import { S17Leaderboard } from './S17Leaderboard'

vi.mock('../flags', () => ({ ACCOUNTS_BOARD: true }))

const published = showcase as Showcase
let fetchSpy: MockInstance<typeof fetch> | undefined

afterEach(() => {
  cleanup()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

function showWith(accounts: Leaderboard['accounts'], viaFile = false) {
  const data = structuredClone(published)
  data.leaderboard.accounts = structuredClone(accounts)
  fetchSpy = viaFile
    ? serveSnapshot(published, { [filePath(published, 'leaderboard.json')]: { body: data.leaderboard } })
    : serveSnapshot(data)
  render(
    <MemoryRouter initialEntries={['/leaderboard']}>
      <S17Leaderboard />
    </MemoryRouter>,
  )
}

const rows = showcaseAccountsBoard.rows ?? []

describe('S17 accounts board, flag on', () => {
  it(`shows the board with ${MIN_ACCOUNTS_FOR_BOARD} rows: code names and bands only`, async () => {
    expect(rows.length).toBe(MIN_ACCOUNTS_FOR_BOARD)
    showWith(showcaseAccountsBoard)
    const table = await screen.findByRole('table', { name: 'Accounts' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Rank', 'Account', 'Handovers band'])
    const body = within(table).getAllByRole('row').slice(1)
    expect(body.length).toBe(MIN_ACCOUNTS_FOR_BOARD)
    body.forEach((row, i) => {
      const r = rows[i]
      if (!r) throw new Error('row')
      const cells = within(row).getAllByRole('cell').map((c) => c.textContent)
      expect(cells).toEqual([r.code_name, r.band])
      expect(ACCOUNT_BANDS as readonly string[]).toContain(cells[1])
      expect(within(row).getByRole('rowheader').textContent).toBe(String(r.rank))
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Accounts' })).toBeTruthy()
  })

  it('shows no board when the file has no rows (below 20 accounts or off in the data)', async () => {
    showWith({ enabled: true, rows: null })
    await screen.findByRole('heading', { level: 2, name: 'Zones' })
    expect(screen.queryByRole('table', { name: 'Accounts' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Accounts' })).toBeNull()
  })

  it('shows no board when the data says the board is not enabled', async () => {
    showWith({ enabled: false, rows: null })
    await screen.findByRole('heading', { level: 2, name: 'Zones' })
    expect(screen.queryByRole('table', { name: 'Accounts' })).toBeNull()
  })

  it('rejects a board of 19 rows: the error card and no figure', async () => {
    showWith({ enabled: true, rows: rows.slice(0, MIN_ACCOUNTS_FOR_BOARD - 1) }, true)
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'The data did not load' })).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    for (const r of rows) expect(document.body.textContent).not.toContain(r.code_name)
  })
})
