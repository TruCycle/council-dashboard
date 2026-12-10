// @vitest-environment jsdom
// S9 with UPLOADS_ENABLED turned on. TEST ONLY: the flag is off in the app.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { uploadFixtures } from '@council/fixtures/uploads'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { withCouncilFiles } from '../test/councilFiles'
import { serveSnapshot } from '../test/serveSnapshot'
import { S09CouncilData } from './S09CouncilData'

vi.mock('../flags', () => ({ UPLOADS_ENABLED: true }))

const data = withCouncilFiles()
let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  fetchSpy = serveSnapshot(data, {
    '/upload/bulky_waste_collections': { status: 202, body: { upload_id: 'upl-t-0042', status: 'in_quarantine' } },
    '/upload/flytipping_clearance': { status: 422, body: {} },
  })
})
afterEach(() => {
  cleanup()
  fetchSpy.mockRestore()
})

async function open() {
  render(
    <MemoryRouter>
      <S09CouncilData />
    </MemoryRouter>,
  )
  return screen.findByRole('region', { name: 'Send a file' })
}

function choose(card: HTMLElement, text: string, name = 'upload.csv') {
  const input = card.querySelector('input')!
  fireEvent.change(input, { target: { files: [new File([text], name, { type: 'text/csv' })] } })
}

function uploads() {
  return fetchSpy.mock.calls.filter(([input]) => String(input).startsWith('/upload/'))
}

describe('S9 with uploads on (test only)', () => {
  it('renders one file input and no other field', async () => {
    const card = await open()
    const fields = document.querySelectorAll('input, select, textarea, form')
    expect(fields.length).toBe(1)
    expect(fields[0]!.getAttribute('type')).toBe('file')
    expect(within(card).getByLabelText('CSV file')).toBe(fields[0])
  })

  it('checks the file in the browser and shows the row errors: a formula cell is not sent', async () => {
    const card = await open()
    choose(card, uploadFixtures.formulaCell.csv)
    fireEvent.click(within(card).getByRole('button', { name: 'Check and send' }))
    const alert = await within(card).findByRole('alert')
    expect(alert.textContent).toContain('The file was not sent')
    expect(alert.textContent).toContain('Row 4, column collections')
    expect(uploads()).toEqual([])
  })

  it('refuses the template of another dataset with a row 1 message, and sends nothing', async () => {
    const card = await open()
    choose(card, uploadFixtures.valid.reuse_shop_tonnage)
    fireEvent.click(within(card).getByRole('button', { name: 'Check and send' }))
    expect((await within(card).findByRole('alert')).textContent).toContain('Row 1: the header row is not the template for bulky waste collections')
    expect(uploads()).toEqual([])
  })

  it('refuses a file that is not named .csv', async () => {
    const card = await open()
    choose(card, uploadFixtures.valid.bulky_waste_collections, 'upload.xlsx')
    fireEvent.click(within(card).getByRole('button', { name: 'Check and send' }))
    expect((await within(card).findByRole('alert')).textContent).toContain('Choose a .csv file')
    expect(uploads()).toEqual([])
  })

  it('sends a good file once and shows the 202 "in quarantine" status', async () => {
    const card = await open()
    choose(card, uploadFixtures.valid.bulky_waste_collections)
    fireEvent.click(within(card).getByRole('button', { name: 'Check and send' }))
    const status = await within(card).findByText(/The file is in quarantine/)
    expect(status.closest('[role="status"]')?.textContent).toContain('upl-t-0042')
    expect(within(card).getByText('In quarantine')).toBeTruthy()
    expect(uploads().length).toBe(1)
    const [input, init] = uploads()[0]!
    expect(input).toBe('/upload/bulky_waste_collections')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({ 'Content-Type': 'text/csv' })
  })

  it('sends to the dataset that the officer chooses, and shows a refusal of the server', async () => {
    const card = await open()
    fireEvent.click(within(card).getByRole('button', { name: 'Fly-tipping clearance' }))
    expect(within(card).getByRole('button', { name: 'Fly-tipping clearance' }).getAttribute('aria-pressed')).toBe('true')
    choose(card, uploadFixtures.valid.flytipping_clearance)
    fireEvent.click(within(card).getByRole('button', { name: 'Check and send' }))
    await waitFor(() => expect(uploads().length).toBe(1))
    expect(String(uploads()[0]![0])).toBe('/upload/flytipping_clearance')
    expect((await within(card).findByRole('alert')).textContent).toContain('status 422')
  })
})
