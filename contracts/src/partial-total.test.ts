/**
 * Property tests of the "at least" figure of the contract helpers (review
 * finding SF-7). This file tests the contract; it does not change it.
 */
import { describe, expect, it } from 'vitest'
import { protectList, protectTable, SUPPRESSION_K, type Cell } from './index'

/** A small fixed generator, so a failure can be repeated. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smallOrLarge = (next: () => number): number => {
  const r = next()
  return r < 0.25 ? 0 : r < 0.6 ? 1 + Math.floor(next() * 4) : 5 + Math.floor(next() * 40)
}

function badPartials(cells: Cell[], raws: number[], k: number): string[] {
  const bad: string[] = []
  cells.forEach((c, i) => {
    if (c.state !== 'partial_total') return
    if (!(c.at_least >= k)) bad.push(`cell ${i}: at_least ${c.at_least} is below k`)
    if (c.at_least > raws[i]!) bad.push(`cell ${i}: at_least ${c.at_least} is above the raw count`)
  })
  return bad
}

describe('partial_total: at_least is k or more, and not above the raw count', () => {
  it('in 1,500 random tables of protectTable', () => {
    const next = rng(20261210)
    let partials = 0
    for (let n = 0; n < 1500; n++) {
      const rows = 1 + Math.floor(next() * 4)
      const cols = 1 + Math.floor(next() * 5)
      const raw = Array.from({ length: rows }, () => Array.from({ length: cols }, () => smallOrLarge(next)))
      const k = next() < 0.2 ? 10 : SUPPRESSION_K
      let t
      try {
        t = protectTable(raw, { k })
      } catch {
        continue
      }
      const rowSums = raw.map((r) => r.reduce((a, b) => a + b, 0))
      const colSums = raw[0]!.map((_, c) => raw.reduce((a, r) => a + r[c]!, 0))
      const grand = rowSums.reduce((a, b) => a + b, 0)
      const cells = [...t.cells.flat(), ...t.rowTotals, ...t.columnTotals, t.grandTotal]
      const raws = [...raw.flat(), ...rowSums, ...colSums, grand]
      partials += cells.filter((c) => c.state === 'partial_total').length
      expect(badPartials(cells, raws, k)).toEqual([])
    }
    // The property is not empty: many totals are "at least" figures.
    expect(partials).toBeGreaterThan(50)
  })

  it('in 1,500 random lists of protectList', () => {
    // The list helper hides a part before its total, so few totals here are
    // "at least" figures. The property must hold for each one that is.
    const next = rng(7)
    for (let n = 0; n < 1500; n++) {
      const raw = Array.from({ length: 1 + Math.floor(next() * 7) }, () => smallOrLarge(next))
      let list
      try {
        list = protectList(raw, { k: SUPPRESSION_K })
      } catch {
        continue
      }
      const total = raw.reduce((a, b) => a + b, 0)
      expect(badPartials([...list.parts, list.total], [...raw, total], SUPPRESSION_K)).toEqual([])
    }
  })
})
