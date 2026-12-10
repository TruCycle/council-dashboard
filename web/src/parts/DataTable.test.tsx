// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTable, type Column } from './DataTable'

afterEach(cleanup)

interface Row { name: string; listed: number }
const columns: Column<Row>[] = [
  { key: 'name', header: 'Zone', render: (r) => r.name },
  { key: 'listed', header: 'Listed', numeric: true, render: (r) => r.listed },
]
const rows: Row[] = [{ name: 'North', listed: 138 }, { name: 'Central', listed: 121 }]

describe('DataTable', () => {
  it('is a real table with a caption', () => {
    render(<DataTable caption="Listed items by zone" columns={columns} rows={rows} rowKey={(r) => r.name} />)
    const table = screen.getByRole('table', { name: 'Listed items by zone' })
    expect(table.querySelector('caption')?.textContent).toBe('Listed items by zone')
  })

  it('marks column headers and row headers with scope', () => {
    render(<DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} />)
    const heads = screen.getAllByRole('columnheader')
    expect(heads.map((h) => h.textContent)).toEqual(['Zone', 'Listed'])
    for (const h of heads) expect(h.getAttribute('scope')).toBe('col')
    const rowHeads = screen.getAllByRole('rowheader')
    expect(rowHeads.map((h) => h.textContent)).toEqual(['North', 'Central'])
    for (const h of rowHeads) expect(h.getAttribute('scope')).toBe('row')
  })

  it('aligns numeric columns to the right, header and cells', () => {
    render(<DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} />)
    expect(screen.getByRole('columnheader', { name: 'Listed' }).className).toContain('text-right')
    expect(screen.getByRole('columnheader', { name: 'Zone' }).className).toContain('text-left')
    const cell = screen.getByRole('cell', { name: '138' })
    expect(cell.className).toContain('text-right')
    expect(cell.className).toContain('tabular-nums')
  })

  it('puts the footer row in tfoot', () => {
    render(
      <DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} footer={{ name: 'All zones', listed: 259 }} />,
    )
    const tfoot = screen.getByRole('table').querySelector('tfoot') as HTMLElement
    expect(tfoot).not.toBeNull()
    expect(within(tfoot).getByRole('rowheader').textContent).toBe('All zones')
    expect(within(tfoot).getByRole('cell').textContent).toBe('259')
  })

  it('always scrolls inside its own box', () => {
    const { container } = render(<DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} />)
    const box = container.firstElementChild as HTMLElement
    expect(box.className).toContain('overflow-x-auto')
    expect(box.className).toContain('relative')
  })

  it('is not a tab stop when the table fits', () => {
    const { container } = render(<DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} />)
    const box = container.firstElementChild as HTMLElement
    expect(box.hasAttribute('tabindex')).toBe(false)
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('is a named tab stop when the table is wider than its box', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(700)
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    try {
      render(<DataTable caption="Zones" columns={columns} rows={rows} rowKey={(r) => r.name} />)
      const region = screen.getByRole('region', { name: 'Zones' })
      expect(region.getAttribute('tabindex')).toBe('0')
    } finally {
      width.mockRestore()
      client.mockRestore()
    }
  })
})
