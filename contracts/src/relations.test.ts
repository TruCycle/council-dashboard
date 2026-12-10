// Contract 1.3: inequality lines (review 4 BLK-1) and published figures that
// disagree (review 4 minor 1).
import { describe, expect, it } from 'vitest'
import { auditLines, cell, CONTRACT_VERSION, findRecoverableCells, type Cell, type Line } from './index'

const v = cell.value
const s = cell.suppressed()
const z = cell.zero()
const none = cell.noFigure()

function line(name: string, parts: [string, Cell][], total: [string, Cell], relation?: Line['relation']): Line {
  return {
    name,
    parts: parts.map(([, c]) => c),
    partIds: parts.map(([id]) => id),
    total: total[1],
    totalId: total[0],
    ...(relation ? { relation } : {}),
  }
}

/**
 * Repro A of review 4 (seed 4242, council-b, 2026-11-09), cut down to the
 * figures that matter: three hidden wards of `listed` add up to 10, two
 * hidden wards of `handed_over` add up to 7, and the third ward handed over 0.
 */
function reproA(withRelations: boolean): Line[] {
  const lines = [
    line('zones listed', [['l05', s], ['l10', s], ['lunk', s], ['l01', v(212)]], ['C1', v(222)]),
    line('zones handed_over', [['h05', s], ['h10', z], ['hunk', s], ['h01', v(83)]], ['HO', v(90)]),
  ]
  if (withRelations) {
    for (const w of ['05', '10', 'unk', '01']) {
      lines.push(line(`ward ${w} handed_over <= listed`, [[`h${w}`, w === '10' ? z : w === '01' ? v(83) : s]], [`l${w}`, w === '01' ? v(212) : s], 'le'))
    }
  }
  return lines
}

describe('contract version', () => {
  it('is 1.3.0', () => {
    expect(CONTRACT_VERSION).toBe('1.4.0')
  })
})

describe('auditLines: inequality lines (relation "le")', () => {
  it('Repro A: equalities alone find nothing', () => {
    expect(auditLines(reproA(false))).toEqual([])
  })

  it('Repro A: with handed_over <= listed, listed of the ward is bounded below k', () => {
    const findings = auditLines(reproA(true))
    expect(findings.map((f) => [f.id, f.reason, f.lower, f.upper])).toEqual([['l10', 'below_k', 1, 3]])
    expect(findings[0]!.lines).toContain('ward 10 handed_over <= listed')
  })

  it('a line with no relation is an equality (1.2 behaviour)', () => {
    const eq = auditLines([line('a', [['x', s], ['y', v(6)]], ['t', v(8)])])
    expect(eq.map((f) => [f.id, f.reason])).toEqual([['x', 'pinned']])
    const le = auditLines([line('a', [['x', s], ['y', v(6)]], ['t', v(8)], 'le')])
    // x + 6 <= 8, so x is 1 or 2: below k, not pinned.
    expect(le.map((f) => [f.id, f.reason, f.lower, f.upper])).toEqual([['x', 'below_k', 1, 2]])
  })

  it('bounds a hidden total from below only: a hidden total above shown parts is safe', () => {
    expect(auditLines([line('a', [['x', v(9)]], ['t', s], 'le')])).toEqual([])
  })

  it('a hidden part under a sum of channels that is not published (partners <= b2c + b2b)', () => {
    const lines = [
      line('b2c + b2b', [['b2c', v(6)], ['b2b', z]], ['sum', none]),
      line('partners <= b2c + b2b', [['p1', s], ['p2', v(5)]], ['sum', none], 'le'),
    ]
    // p1 + 5 <= 6 and p1 >= 1: p1 is 1.
    expect(auditLines(lines).map((f) => [f.id, f.reason, f.lower, f.upper])).toEqual([['p1', 'pinned', 1, 1]])
  })

  it('a relation that the published values break is inconsistent', () => {
    const f = auditLines([line('C7 <= C1', [['C7', v(30)]], ['C1', v(20)], 'le')])
    expect(f.map((x) => x.reason)).toEqual(['inconsistent'])
    expect(findRecoverableCells([line('C7 <= C1', [['C7', v(30)]], ['C1', v(20)], 'le')])).toEqual(['C7 <= C1'])
    expect(auditLines([line('C7 <= C1', [['C7', v(20)]], ['C1', v(20)], 'le')])).toEqual([])
  })

  it('refuses an unknown relation', () => {
    const bad = { ...line('x', [['a', v(5)]], ['b', v(5)]), relation: 'ge' } as unknown as Line
    expect(() => auditLines([bad])).toThrow(RangeError)
  })
})

describe('auditLines: published figures that disagree (review 4 minor 1)', () => {
  it('an equation of published values only that does not add up is inconsistent', () => {
    // S16: chain offered = 999 next to C1 = 412.
    const lines = [line('chain offered', [['chain offered', v(999)]], ['C1', v(412)])]
    const findings = auditLines(lines)
    expect(findings.map((f) => [f.reason, f.lines])).toEqual([['inconsistent', ['chain offered']]])
    expect(findRecoverableCells(lines)).toEqual(['chain offered'])
  })

  it('an equation of published values that adds up is fine', () => {
    expect(auditLines([line('chain offered', [['chain offered', v(412)]], ['C1', v(412)])])).toEqual([])
  })

  it('two lines that give one unpublished total two values are inconsistent', () => {
    const lines = [
      line('C3 + C8', [['C3', v(20)], ['C8', v(10)]], ['handed', none]),
      line('wards handed_over', [['w1', v(20)], ['w2', v(11)]], ['handed', none]),
    ]
    const findings = auditLines(lines)
    expect(findings.length).toBeGreaterThan(0)
    expect(findings.every((f) => f.reason === 'inconsistent')).toBe(true)
    expect(findRecoverableCells(lines).sort()).toEqual(['C3 + C8', 'wards handed_over'])
  })
})
