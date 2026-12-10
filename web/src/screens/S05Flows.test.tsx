// @vitest-environment jsdom
// Gap 2 of the KQ-03 triage (DEP-339): the four channel tiles of S5, above
// the tables. Each tile repeats the published cell of its channel
// (flows.by_channel). Nothing is added. Synthetic data only.
import { CHANNEL_LABELS, cell, EXCHANGE_CHANNELS } from '@council/contracts'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, type MockInstance } from 'vitest'
import type { Showcase } from '../data/source'
import { definitionPath, describeCell } from '../parts'
import { serveSnapshot } from '../test/serveSnapshot'
import { standinKg } from '../test/standinKg'
import { S05Flows } from './S05Flows'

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
      <S05Flows />
    </MemoryRouter>,
  )
}

describe('S5 channel tiles', () => {
  it('shows one tile for each channel, in contract order, above the tables', async () => {
    show()
    await screen.findByRole('heading', { level: 2, name: 'Exchanges by channel' })
    const tiles = screen.getByRole('region', { name: 'Exchanges by channel this week' })
    const labels = within(tiles)
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
    expect(labels).toEqual(EXCHANGE_CHANNELS.map((ch) => CHANNEL_LABELS[ch]))
    // The tiles come before the first table.
    const table = screen.getByRole('table', { name: 'Exchanges by channel' })
    expect(tiles.compareDocumentPosition(table) & 4).toBe(4)
  })

  it('shows the published cell of each channel, and a link to its definition', async () => {
    show()
    await screen.findByRole('heading', { level: 2, name: 'Exchanges by channel' })
    const tiles = screen.getByRole('region', { name: 'Exchanges by channel this week' })
    for (const { channel, exchanges } of standinKg.flows.by_channel) {
      const tile = within(tiles).getByRole('region', { name: CHANNEL_LABELS[channel] })
      expect(tile.querySelector('[data-visible]')?.textContent).toBe(describeCell(exchanges).visible)
      expect(within(tile).getByRole('link', { name: `Definition of ${CHANNEL_LABELS[channel]}` }).getAttribute('href')).toBe(
        definitionPath(`channel_${channel}`),
      )
    }
  })

  it('never shows a number for a suppressed channel', async () => {
    const data = structuredClone(standinKg)
    // A suppressed channel: the guard is not part of this test, only the tile.
    const b2b = data.flows.by_channel.find((c) => c.channel === 'b2b')!
    b2b.exchanges = cell.suppressed()
    show(data)
    // The guard may refuse this file; either way no number shows for b2b.
    await screen.findByRole('heading', { level: 1, name: 'Exchange flows' })
    await screen.findByText(/The data did not load|Business to business/)
    const tile = screen.queryByRole('region', { name: CHANNEL_LABELS.b2b })
    if (tile) {
      expect(tile.querySelector('[data-state]')?.getAttribute('data-state')).toBe('suppressed')
      expect(tile.querySelector('[data-visible]')?.textContent).not.toMatch(/\d/)
    } else {
      expect(screen.getByText(/The data did not load/)).toBeTruthy()
    }
  })
})
