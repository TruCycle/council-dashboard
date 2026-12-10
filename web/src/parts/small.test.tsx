// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { cell } from '@council/contracts'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LoadingState } from './LoadingState'
import { OutcomeBar, REST_LABEL, type BarSegment } from './OutcomeBar'
import { ShareBar } from './ShareBar'
import { SourceBadge } from './SourceBadge'
import { StatTile } from './StatTile'

afterEach(cleanup)

const SEGMENTS: BarSegment[] = [
  { id: 'a', label: 'Handed over (recorded)', cell: cell.value(100), tone: 'deep' },
  { id: 'b', label: 'Partner route', cell: cell.suppressed(), tone: 'muted' },
  { id: 'c', label: 'Stayed with owner', cell: cell.notCaptured(), tone: 'soft' },
  { id: 'd', label: 'Still open', cell: cell.value(200), tone: 'control' },
  { id: 'e', label: 'Referred', cell: cell.zero(), tone: 'mint' },
]

function drawn(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>('[data-segment]')]
}

describe('OutcomeBar', () => {
  it('draws only the published parts, each as its share of the total', () => {
    const { container } = render(<OutcomeBar segments={SEGMENTS} total={cell.value(400)} />)
    const segments = drawn(container)
    expect(segments.map((s) => s.dataset.segment)).toEqual(['a', 'd'])
    expect(segments.map((s) => s.style.width)).toEqual(['25%', '50%'])
    expect(segments.map((s) => s.textContent)).toEqual(['100', '200'])
  })

  it('puts no number on the rest of the track', () => {
    const { container } = render(<OutcomeBar segments={SEGMENTS} total={cell.value(400)} />)
    const track = container.querySelector('[data-track]') as HTMLElement
    expect(track.getAttribute('aria-hidden')).toBe('true')
    // 100 and 200 are published. 400 - 300 = 100 is never worked out, and the
    // only "100" on the track is the published part.
    expect(track.textContent).toBe('100200')
  })

  it('lists every part in the key with its state in words, and the rest with no figure', () => {
    render(<OutcomeBar segments={SEGMENTS} total={cell.value(400)} />)
    const items = screen.getAllByRole('listitem')
    expect(items.length).toBe(SEGMENTS.length + 1)
    expect(within(items[1] as HTMLElement).getByText('Suppressed', { selector: '[data-visible]' })).toBeTruthy()
    expect(within(items[2] as HTMLElement).getByText('Not captured', { selector: '[data-visible]' })).toBeTruthy()
    const rest = items.at(-1) as HTMLElement
    expect(rest.textContent).toBe(REST_LABEL)
    expect(REST_LABEL).toBe('Not captured or not shown')
    expect(rest.textContent).not.toMatch(/\d/)
  })

  it('draws a segment only for a value: never for a partial total or any other state (M12)', () => {
    const others: BarSegment[] = [
      { id: 'p', label: 'Partner route', cell: cell.partialTotal(150), tone: 'muted' },
      { id: 's', label: 'Stayed with owner', cell: cell.suppressed(), tone: 'soft' },
      { id: 'n', label: 'Referred', cell: cell.notCaptured(), tone: 'mint' },
      { id: 'z', label: 'Still open', cell: cell.zero(), tone: 'control' },
      { id: 'f', label: 'Other', cell: cell.noFigure(), tone: 'deep' },
    ]
    const { container } = render(<OutcomeBar segments={others} total={cell.value(400)} />)
    expect(drawn(container)).toEqual([])
    const track = container.querySelector('[data-track]') as HTMLElement
    expect(track.children.length).toBe(0)
    expect(track.textContent).toBe('')
    cleanup()
    // One partial total between two values: only the values are drawn.
    const mixed: BarSegment[] = [SEGMENTS[0] as BarSegment, others[0] as BarSegment, SEGMENTS[3] as BarSegment]
    const again = render(<OutcomeBar segments={mixed} total={cell.value(400)} />)
    expect(drawn(again.container).map((s) => s.dataset.segment)).toEqual(['a', 'd'])
    expect(again.container.querySelector('[data-track]')?.textContent).toBe('100200')
  })

  it('draws no segment when the total is not a published value', () => {
    for (const total of [cell.suppressed(), cell.partialTotal(300), cell.notCaptured(), cell.zero()]) {
      const { container } = render(<OutcomeBar segments={SEGMENTS} total={total} />)
      expect(drawn(container)).toEqual([])
      cleanup()
    }
  })
})

describe('ShareBar', () => {
  it('shows the label, the figure and the share, and draws the share', () => {
    const { container } = render(<ShareBar label="Matched" cell={cell.value(203)} percent={49} />)
    expect(screen.getByText('Matched')).toBeTruthy()
    expect(screen.getByText('203', { selector: '[data-visible]' })).toBeTruthy()
    expect(screen.getByText('49%')).toBeTruthy()
    const fill = container.querySelector('[data-fill]') as HTMLElement
    expect(fill.style.width).toBe('49%')
    expect((fill.parentElement as HTMLElement).getAttribute('aria-hidden')).toBe('true')
  })

  it('draws an empty bar and no share when the figure is not published', () => {
    const { container } = render(<ShareBar label="Passed reuse check" cell={cell.notCaptured()} percent={null} />)
    expect((container.querySelector('[data-fill]') as HTMLElement).style.width).toBe('0%')
    expect(container.textContent).not.toContain('%')
    expect(screen.getByText('Not captured', { selector: '[data-visible]' })).toBeTruthy()
  })

  it('keeps the bar between 0 and 100', () => {
    const { container } = render(<ShareBar label="Listed" cell={cell.value(5)} percent={140} />)
    expect((container.querySelector('[data-fill]') as HTMLElement).style.width).toBe('100%')
  })
})

describe('StatTile', () => {
  function tile(props: Partial<Parameters<typeof StatTile>[0]> = {}) {
    return render(
      <MemoryRouter>
        <StatTile label="Listed" cell={cell.value(1574)} caption="Items listed in the week" {...props} />
      </MemoryRouter>,
    )
  }

  it('is a section named by its h2 label, with the figure and the caption', () => {
    tile()
    const section = screen.getByRole('region', { name: 'Listed' })
    expect(within(section).getByRole('heading', { level: 2 }).textContent).toBe('Listed')
    expect(within(section).getByText('1,574', { selector: '[data-visible]' })).toBeTruthy()
    expect(within(section).getByText('Items listed in the week')).toBeTruthy()
  })

  it('has a definition link only when a route is given, and the link names its count', () => {
    tile()
    expect(screen.queryByRole('link')).toBeNull()
    cleanup()
    tile({ definitionTo: '/definitions' })
    const link = screen.getByRole('link', { name: 'Definition of Listed' })
    expect(link.getAttribute('href')).toBe('/definitions')
  })

  it('has three tones, and the dark tone never uses dark text', () => {
    const tones = (['plain', 'tinted', 'dark'] as const).map((tone) => {
      const { container } = tile({ tone })
      const cls = (container.firstElementChild as HTMLElement).className
      cleanup()
      return cls
    })
    expect(tones[0]).toContain('bg-tc-brand-surface')
    expect(tones[1]).toContain('bg-tc-brand-mintSoft')
    expect(tones[2]).toContain('bg-tc-brand-deep')
    expect(tones[2]).toContain('text-tc-brand-surface')
  })

  it('shows a state in words, never as a number', () => {
    tile({ cell: cell.suppressed() })
    const section = screen.getByRole('region', { name: 'Listed' })
    expect(within(section).getByText('Suppressed', { selector: '[data-visible]' })).toBeTruthy()
    expect((section.querySelector('[data-state]') as HTMLElement).textContent).not.toMatch(/\d/)
  })
})

describe('LoadingState', () => {
  it('is a status that a screen reader speaks: a label and no aria-busy', () => {
    render(<LoadingState label="Loading Overview" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Loading Overview')
    expect(status.hasAttribute('aria-busy')).toBe(false)
  })
})

describe('SourceBadge', () => {
  it('names the two sources of contract v1', () => {
    render(<SourceBadge source="trucycle" />)
    expect(screen.getByText('TruCycle')).toBeTruthy()
    cleanup()
    render(<SourceBadge source="council_upload" />)
    expect(screen.getByText('Council upload')).toBeTruthy()
  })
})
