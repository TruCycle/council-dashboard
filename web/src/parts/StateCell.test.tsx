// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { cell, CELL_STATES, type Cell } from '@council/contracts'
import { afterEach, describe, expect, it } from 'vitest'
import { StateCell } from './StateCell'

afterEach(cleanup)

/** The text that a sighted user reads, and the text of a screen reader. */
function texts(c: Cell) {
  const { container } = render(<StateCell cell={c} />)
  const root = container.firstElementChild as HTMLElement
  const visible = root.querySelector('[data-visible]')
  const sr = root.querySelector('.sr-only')
  return { root, visible: visible?.textContent ?? '', sr: sr?.textContent ?? '', ariaHidden: visible?.getAttribute('aria-hidden') }
}

describe('StateCell', () => {
  it('shows a value with a thousands separator', () => {
    const t = texts(cell.value(1574))
    expect(t.visible).toBe('1,574')
    expect(t.sr).toBe('1,574')
    expect(t.root.dataset.state).toBe('value')
  })

  it('shows a real zero as 0', () => {
    const t = texts(cell.zero())
    expect(t.visible).toBe('0')
    expect(t.sr).toBe('0')
  })

  it('shows "Not captured" and explains it to a screen reader', () => {
    const t = texts(cell.notCaptured())
    expect(t.visible).toBe('Not captured')
    expect(t.sr).toBe('Not captured. The resident app does not record this yet')
  })

  it('shows "Suppressed" and explains it to a screen reader', () => {
    const t = texts(cell.suppressed())
    expect(t.visible).toBe('Suppressed')
    expect(t.sr).toBe('Suppressed to protect a small group')
  })

  it('shows a partial total as "22+"', () => {
    const t = texts(cell.partialTotal(22))
    expect(t.visible).toBe('22+')
    expect(t.sr).toBe('At least 22. One or more parts are suppressed.')
  })

  it('shows a dash for no figure', () => {
    const t = texts(cell.noFigure())
    expect(t.visible).toBe('—')
    expect(t.sr).toBe('No figure supplied')
  })

  it('never shows a state as zero by mistake', () => {
    for (const c of [cell.notCaptured(), cell.suppressed(), cell.noFigure()]) {
      const t = texts(c)
      expect(t.visible).not.toBe('0')
      expect(t.sr).not.toBe('0')
      cleanup()
    }
  })

  it('hides the visible text from a screen reader, so that it is read once', () => {
    const states: Cell[] = [
      cell.value(97), cell.zero(), cell.notCaptured(), cell.suppressed(), cell.partialTotal(22), cell.noFigure(),
    ]
    expect(states.map((s) => s.state)).toEqual([...CELL_STATES])
    for (const c of states) {
      const t = texts(c)
      expect(t.ariaHidden).toBe('true')
      expect(t.sr.length).toBeGreaterThan(0)
      cleanup()
    }
  })
})
