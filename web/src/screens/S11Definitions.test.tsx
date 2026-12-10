// @vitest-environment jsdom
// Gap 6 of the KQ-03 triage (DEP-339): S11 Definitions has one summary table
// of every entry, with a group picker that only changes which rows show.
// The full definitions stay on the page. The text comes from the metric
// dictionary of the contract (bundled). No data file is read.
import { METRIC_DICTIONARY } from '@council/contracts'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { definitionPath } from '../parts'
import { S11Definitions } from './S11Definitions'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function show() {
  return render(
    <MemoryRouter initialEntries={['/definitions']}>
      <S11Definitions />
    </MemoryRouter>,
  )
}

const entries = METRIC_DICTIONARY.entries
const groups = [...new Set(entries.map((e) => e.group))]

function bodyRows(table: HTMLElement) {
  return within(table).getAllByRole('row').slice(1)
}

describe('S11 summary table', () => {
  it('has one table with a row for each entry, before the full definitions', () => {
    show()
    const table = screen.getByRole('table', { name: 'All definitions' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Measure', 'Group', 'Source', `Method ${METRIC_DICTIONARY.method_version}`])
    expect(bodyRows(table).length).toBe(entries.length)
    const firstEntry = document.getElementById(`def-${entries[0]!.id.toLowerCase()}`)!
    expect(table.compareDocumentPosition(firstEntry) & 4).toBe(4)
  })

  it('links each row to its full definition on the same page', () => {
    show()
    const table = screen.getByRole('table', { name: 'All definitions' })
    bodyRows(table).forEach((row, i) => {
      const entry = entries[i]!
      const link = within(row).getByRole('link', { name: entry.label })
      expect(link.getAttribute('href')).toBe(definitionPath(entry.id))
      expect(row.textContent).toContain(entry.group)
      expect(row.textContent).toContain(entry.captured_v1 === 'captured' ? 'Captured' : 'Not captured')
    })
  })

  it('keeps every full definition: meaning and known limits', () => {
    show()
    for (const entry of entries) {
      const article = document.getElementById(definitionPath(entry.id).split('#')[1]!)!
      expect(article.textContent).toContain(entry.meaning)
      for (const limit of entry.limits) expect(article.textContent).toContain(limit)
    }
  })

  it('has a group picker that shows the rows of one group only, and keeps the full definitions', () => {
    show()
    const picker = screen.getByRole('button', { name: 'Group All groups' })
    fireEvent.click(picker)
    expect(within(screen.getByRole('list', { name: 'Group' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'All groups',
      ...groups,
    ])
    const group = groups[2]!
    fireEvent.click(within(screen.getByRole('list', { name: 'Group' })).getByRole('button', { name: group }))
    const rows = bodyRows(screen.getByRole('table', { name: 'All definitions' }))
    expect(rows.length).toBe(entries.filter((e) => e.group === group).length)
    for (const row of rows) expect(row.textContent).toContain(group)
    expect(document.querySelectorAll('article').length).toBe(entries.length)
  })

  it('reads no data file and has no form control', () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    show()
    expect(spy).not.toHaveBeenCalled()
    expect(document.querySelector('form, input, select, textarea')).toBeNull()
  })
})
