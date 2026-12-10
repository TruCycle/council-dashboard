// @vitest-environment jsdom
/// <reference types="node" />
import '../test/leafletJsdom'
import { cell } from '@council/contracts'
import type { Cell } from '@council/contracts'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { standinBoundary, standinKg } from '../test/standinKg'
import { shadeWards, STEP_COUNT, WARD_LABEL, ZoneMap, type MapWard } from './ZoneMap'


afterEach(cleanup)

const wards: MapWard[] = standinKg.zones.zones.map((z) => ({ zone_code: z.zone_code, name: z.name, cell: z.measures.listed }))

function draw(rows: MapWard[] = wards, onSelect = vi.fn(), selected: string | null = null) {
  const view = render(
    <ZoneMap boundary={standinBoundary} wards={rows} measureLabel="Listed" selected={selected} onSelect={onSelect} />,
  )
  return { ...view, onSelect }
}

const v = (n: number): Cell => cell.value(n)

describe('shadeWards: five steps from the published values', () => {
  it('has five steps', () => {
    expect(STEP_COUNT).toBe(5)
  })

  it('puts each value in a step by its rank, the smallest in step 1 and the largest in step 5', () => {
    const shade = shadeWards([v(10), v(20), v(30), v(40), v(50), v(60), v(70), v(80), v(90), v(100)])
    expect([10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((n) => shade(v(n)))).toEqual([
      { kind: 'step', step: 1 },
      { kind: 'step', step: 1 },
      { kind: 'step', step: 2 },
      { kind: 'step', step: 2 },
      { kind: 'step', step: 3 },
      { kind: 'step', step: 3 },
      { kind: 'step', step: 4 },
      { kind: 'step', step: 4 },
      { kind: 'step', step: 5 },
      { kind: 'step', step: 5 },
    ])
  })

  it('gives equal values the same step', () => {
    const shade = shadeWards([v(7), v(7), v(7), v(9)])
    expect(shade(v(7))).toEqual(shade(v(7)))
    expect(shade(v(7))).toEqual({ kind: 'step', step: 1 })
  })

  it('never gives a step to a hidden, zero or missing figure', () => {
    const shade = shadeWards([v(10), cell.suppressed(), cell.zero(), cell.notCaptured(), cell.noFigure(), cell.partialTotal(9)])
    expect(shade(cell.suppressed())).toEqual({ kind: 'suppressed' })
    expect(shade(cell.zero())).toEqual({ kind: 'zero' })
    expect(shade(cell.notCaptured())).toEqual({ kind: 'none' })
    expect(shade(cell.noFigure())).toEqual({ kind: 'none' })
    expect(shade(cell.partialTotal(9))).toEqual({ kind: 'none' })
  })
})

describe('ZoneMap', () => {
  it('shows the ward name and the published figure together in each permanent label (R-28)', () => {
    const { container } = draw()
    for (const ward of wards) {
      const label = container.querySelector(`.${WARD_LABEL}[data-zone="${ward.zone_code}"]`)
      const value = label?.querySelector('.tc-ward-value')
      const name = label?.querySelector('.tc-ward-name')
      expect(name?.textContent).toBe(ward.name)
      // Present without hover: the tooltip is permanent, not a hover-only label.
      expect(value?.closest('.leaflet-tooltip')).not.toBeNull()
      expect(value?.textContent).toBe(ward.cell.state === 'value' ? ward.cell.value.toLocaleString('en-GB') : 'Suppressed')
    }
  })

  it('updates the permanent ward name when the data changes but the figures stay the same', () => {
    const { container, rerender } = draw()
    const rows = wards.map((w, i) => i === 0 ? { ...w, name: 'New Sample Ward' } : w)
    rerender(<ZoneMap boundary={standinBoundary} wards={rows} measureLabel="Listed" selected={null} onSelect={vi.fn()} />)
    const label = container.querySelector(`.${WARD_LABEL}[data-zone="${rows[0]!.zone_code}"]`)
    expect(label?.querySelector('.tc-ward-name')?.textContent).toBe('New Sample Ward')
  })

  it('renders markup-looking ward names as text, never as HTML', () => {
    const rows = wards.map((w, i) => i === 0 ? { ...w, name: '<strong>Sample & Ward</strong>' } : w)
    const { container } = draw(rows)
    const label = container.querySelector(`.${WARD_LABEL}[data-zone="${rows[0]!.zone_code}"]`)
    const name = label?.querySelector('.tc-ward-name')
    expect(name?.textContent).toBe('<strong>Sample & Ward</strong>')
    expect(name?.children.length).toBe(0)
    expect(container.querySelector('.leaflet-tooltip strong')).toBeNull()
  })

  it('draws one SVG path for each ward, and no marker, tile, image or pin of any kind', () => {
    const { container } = draw()
    expect(container.querySelectorAll('path.tc-ward').length).toBe(wards.length)
    for (const selector of [
      '.leaflet-marker-icon',
      '.leaflet-marker-shadow',
      '.leaflet-tile',
      '.leaflet-tile-container',
      '.leaflet-popup',
      'img',
      'image',
      'circle',
      'canvas',
    ]) {
      expect(container.querySelectorAll(selector).length, selector).toBe(0)
    }
    expect(container.querySelector('.leaflet-tile-pane')?.children.length ?? 0).toBe(0)
    expect(container.querySelector('.leaflet-marker-pane')?.children.length ?? 0).toBe(0)
    expect(container.querySelector('.leaflet-shadow-pane')?.children.length ?? 0).toBe(0)
  })

  it('has no attribution, no zoom control, no outside link and no tab stop', () => {
    const { container } = draw()
    expect(container.querySelector('.leaflet-control-attribution')).toBeNull()
    expect(container.querySelector('.leaflet-control-zoom')).toBeNull()
    expect(container.querySelector('a')).toBeNull()
    expect(container.querySelectorAll('[tabindex]:not([tabindex="-1"]), a, button').length).toBe(0)
  })

  it('shades a value ward with a zone step class, and hatches a suppressed ward', () => {
    const { container } = draw()
    const paths = [...container.querySelectorAll<SVGPathElement>('path.tc-ward')]
    wards.forEach((ward, i) => {
      const cls = paths[i]!.getAttribute('class') ?? ''
      if (ward.cell.state === 'value') expect(cls, ward.name).toMatch(/\btc-ward-step-[1-5]\b/)
      if (ward.cell.state === 'suppressed') expect(cls, ward.name).toMatch(/\btc-ward-suppressed\b/)
    })
    expect(container.querySelector('pattern#tc-ward-hatch')).not.toBeNull()
  })

  it('writes "Suppressed" and no number on a suppressed ward', () => {
    const rows = wards.map((w, i) => (i === 2 ? { ...w, cell: cell.suppressed() } : w))
    const { container } = draw(rows)
    const label = container.querySelector(`.${WARD_LABEL}[data-zone="${rows[2]!.zone_code}"]`)
    expect(label?.querySelector('.tc-ward-name')?.textContent).toBe(rows[2]!.name)
    expect(label?.querySelector('.tc-ward-value')?.textContent).toBe('Suppressed')
    expect(label?.querySelector('.tc-ward-value')?.textContent).not.toMatch(/\d/)
  })

  it('writes on each ward its name and the same text as the table cell (StateCell wording)', () => {
    const { container } = draw()
    const labels = [...container.querySelectorAll(`.${WARD_LABEL}`)].map((l) => [
      l.getAttribute('data-zone'),
      l.querySelector('.tc-ward-name')?.textContent,
      l.querySelector('.tc-ward-value')?.textContent,
    ])
    expect(labels).toEqual(
      wards.map((w) => [w.zone_code, w.name, w.cell.state === 'value' ? w.cell.value.toLocaleString('en-GB') : 'Suppressed']),
    )
  })

  it('selects a ward on a click, and marks the selected ward', () => {
    const { container, onSelect } = draw(wards, vi.fn(), wards[1]!.zone_code)
    const paths = container.querySelectorAll('path.tc-ward')
    fireEvent.click(paths[3]!)
    expect(onSelect).toHaveBeenCalledWith(wards[3]!.zone_code)
    expect(paths[1]!.getAttribute('class')).toMatch(/\btc-ward-selected\b/)
    expect(container.querySelectorAll('.tc-ward-selected').length).toBe(1)
  })

  it('leaves a ward of the data with no polygon out of the map (the table still has it)', () => {
    const { container } = draw([...wards, { zone_code: 'a-w77', name: 'Spare Ward', cell: v(9) }])
    expect(container.querySelectorAll('path.tc-ward').length).toBe(wards.length)
  })
})

describe('Leaflet CSS (rule R-24)', () => {
  const read = (...parts: string[]) => readFileSync(join(import.meta.dirname, ...parts), 'utf8')
  const ours = read('leaflet-tokens.css')
  const original = read('..', '..', '..', 'node_modules', 'leaflet', 'dist', 'leaflet.css')
  const mapSource = read('ZoneMap.tsx')
  const selectors = (css: string) =>
    [...css.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.replace(/\s+/g, ' ').trim())

  it('is the copy of Leaflet 1.9.4 with every rule except the three image rules', () => {
    const removed = ['.leaflet-control-layers-toggle', '.leaflet-retina .leaflet-control-layers-toggle', '.leaflet-default-icon-path']
    const expected = selectors(original)
    const kept = expected.filter((s) => !removed.includes(s))
    expect(expected.length - kept.length).toBe(3)
    expect(selectors(ours)).toEqual(kept)
  })

  it('loads no file: it has no url() other than the old VML behaviour', () => {
    expect([...ours.matchAll(/url\(([^)]*)\)/g)].map((m) => m[1])).toEqual(['#default#VML'])
  })

  it('has no colour literal: each colour is a token read through theme()', () => {
    const body = ours.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|(?<![\w-])(white|black)(?![\w-])/)
  })

  it('is the Leaflet CSS that the app bundles: the original is not imported anywhere', () => {
    const map = mapSource
    expect(map).toMatch(/import '\.\/leaflet-tokens\.css'/)
    expect(map).not.toMatch(/leaflet\/dist\/leaflet\.css/)
  })
})
