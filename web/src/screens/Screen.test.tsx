// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Showcase } from '../data/source'
import { standin } from '../test/standin'
import { Screen } from './Screen'

const load = vi.hoisted(() => vi.fn<(signal?: AbortSignal) => Promise<unknown>>())
vi.mock('../data/source', () => ({ loadShowcase: load, loadOperations: () => Promise.resolve({ status: 'officer' }) }))

beforeEach(() => {
  load.mockReset()
})
afterEach(cleanup)

function show() {
  return render(
    <MemoryRouter>
      <Screen title="Overview" lead="Lead">
        {(data: Showcase) => <p>Ready: {data.manifest.council.name}</p>}
      </Screen>
    </MemoryRouter>,
  )
}

describe('Screen', () => {
  it('shows a skeleton status while the data loads, and keeps the banner', () => {
    load.mockReturnValue(new Promise(() => {}))
    show()
    const statuses = screen.getAllByRole('status').map((s) => s.textContent)
    expect(statuses).toContain('Loading Overview')
    expect(statuses.some((s) => s?.includes('Synthetic data'))).toBe(true)
    expect(screen.queryByText(/^Ready/)).toBeNull()
    expect(screen.queryByRole('group', { name: 'Scope' })).toBeNull()
  })

  it('shows the data and the scope line when the load succeeds', async () => {
    load.mockResolvedValue(standin)
    show()
    expect(await screen.findByText('Ready: Sample Borough Council')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Scope' })).toBeTruthy()
    expect(screen.queryByText('Loading Overview')).toBeNull()
  })

  it('shows "could not load" with no figure when the load fails', async () => {
    load.mockRejectedValue(new Error('offline'))
    show()
    expect(await screen.findByRole('heading', { level: 2, name: 'The data did not load' })).toBeTruthy()
    expect(screen.getByText(/Nothing is shown as zero/)).toBeTruthy()
    expect(screen.queryByText(/^Ready/)).toBeNull()
    expect(document.querySelector('[data-state]')).toBeNull()
    expect(screen.getByRole('main').textContent).not.toMatch(/\d/)
  })

  it('loads again on "Try again" and then shows the data', async () => {
    load.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(standin)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Ready: Sample Borough Council')).toBeTruthy()
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('The data did not load')).toBeNull()
  })

  it('stays on the error state when the second load fails also', async () => {
    load.mockRejectedValue(new Error('offline'))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('gives each load a signal, and cancels it when the screen goes away', async () => {
    load.mockReturnValue(new Promise(() => {}))
    const { unmount } = show()
    const signal = load.mock.calls[0]?.[0]
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('cancels the first load when "Try again" starts the second', async () => {
    load.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(standin)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await screen.findByText('Ready: Sample Borough Council')
    expect(load.mock.calls[0]?.[0]?.aborted).toBe(true)
    expect(load.mock.calls[1]?.[0]?.aborted).toBe(false)
  })

  it('removes the synthetic banner text only when the manifest says the data is real', async () => {
    load.mockResolvedValue({ ...standin, manifest: { ...standin.manifest, synthetic: false } })
    show()
    await screen.findByText('Ready: Sample Borough Council')
    expect(screen.queryByText(/Synthetic data/)).toBeNull()
    expect(screen.getByText('Read only · No item actions')).toBeTruthy()
  })
})
