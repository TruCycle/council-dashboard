import { describe, expect, it } from 'vitest'
import { isFormulaCell, isMonday, UPLOAD_DATASETS, UPLOAD_MAX_BYTES, UPLOAD_TEMPLATES } from '@council/contracts'
import { CANARY, COUNCILS, uploadFixtures } from './index'

/** The fixtures use no quoted cell, so a plain split is enough here. */
function parse(csv: string): string[][] {
  return csv
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split(','))
}

const hasFormula = (csv: string) => parse(csv).some((row) => row.some(isFormulaCell))

describe('uploadFixtures', () => {
  it('has one valid file for each template', () => {
    expect(Object.keys(uploadFixtures.valid).sort()).toEqual([...UPLOAD_DATASETS].sort())
    const zones = new Set(COUNCILS[0]?.zones.map((z) => z.zone_code))
    for (const dataset of UPLOAD_DATASETS) {
      const csv = uploadFixtures.valid[dataset]
      const [header, ...rows] = parse(csv)
      expect(header).toEqual([...UPLOAD_TEMPLATES[dataset]])
      expect(rows.length).toBeGreaterThanOrEqual(3)
      for (const row of rows) {
        expect(row).toHaveLength(UPLOAD_TEMPLATES[dataset].length)
        expect(row[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(row[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect((row[0] ?? '') <= (row[1] ?? '')).toBe(true)
        if (header?.[2] === 'zone_code') expect(zones.has(row[2] ?? '')).toBe(true)
        if (dataset === 'flytipping_clearance') {
          // A weekly file runs from Monday to Sunday.
          expect(isMonday(row[0] ?? '')).toBe(true)
          expect(Date.parse(`${row[1]}T00:00:00Z`) - Date.parse(`${row[0]}T00:00:00Z`)).toBe(6 * 86_400_000)
        }
        expect(Number(row[3])).toBeGreaterThanOrEqual(0)
        expect(Number(row[4])).toBeGreaterThanOrEqual(0)
      }
      expect(hasFormula(csv)).toBe(false)
      expect(csv.endsWith('\n')).toBe(true)
      expect(new TextEncoder().encode(csv).length).toBeLessThan(UPLOAD_MAX_BYTES)
      expect(csv).not.toContain(CANARY)
    }
  })

  it('has a file with a formula cell under a correct header', () => {
    const { dataset, csv } = uploadFixtures.formulaCell
    const [header, ...rows] = parse(csv)
    expect(header).toEqual([...UPLOAD_TEMPLATES[dataset]])
    expect(rows.flat().filter(isFormulaCell)).toEqual(['=SUM(D2:D3)'])
  })

  it('has a file with a wrong header and clean cells', () => {
    const { dataset, csv } = uploadFixtures.wrongHeader
    const [header] = parse(csv)
    expect(header).not.toEqual([...UPLOAD_TEMPLATES[dataset]])
    for (const other of UPLOAD_DATASETS) expect(header).not.toEqual([...UPLOAD_TEMPLATES[other]])
    expect(header).toHaveLength(UPLOAD_TEMPLATES[dataset].length)
    expect(hasFormula(csv)).toBe(false)
  })

  it('has a file with a cell that starts with a tab', () => {
    const { dataset, csv } = uploadFixtures.tabCell
    const [header, ...rows] = parse(csv)
    expect(header).toEqual([...UPLOAD_TEMPLATES[dataset]])
    expect(rows.flat().filter(isFormulaCell)).toEqual(['\t7'])
  })
})
