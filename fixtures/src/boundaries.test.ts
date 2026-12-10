import { describe, expect, it } from 'vitest'
import { boundaryPath } from '@council/contracts'
import { boundaries, boundaryGeoJson, BOUNDARY_VERSION, CANARY, COUNCIL_IDS, COUNCILS, showcaseBoundary } from './index'

type Point = readonly [number, number]

function area(ring: readonly Point[]): number {
  let twice = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i] as Point
    const [x2, y2] = ring[i + 1] as Point
    twice += x1 * y2 - x2 * y1
  }
  return twice / 2
}

function contains(ring: readonly Point[], [px, py]: Point): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as Point
    const [xj, yj] = ring[j] as Point
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

describe('boundaries', () => {
  it('has one file for each council, at the path of the contract', () => {
    expect(Object.keys(boundaries).sort()).toEqual([...COUNCIL_IDS])
    expect(BOUNDARY_VERSION).toBe('v1')
    for (const id of COUNCIL_IDS) {
      expect(boundaryPath(id, BOUNDARY_VERSION)).toBe(`boundaries/${id}/v1.geojson`)
      expect(boundaryGeoJson(id)).toEqual(boundaries[id])
    }
    expect(() => boundaryGeoJson('council-z')).toThrow(RangeError)
  })

  for (const council of COUNCILS) {
    describe(council.id, () => {
      const collection = boundaries[council.id]
      const rings = collection.features.map((f) => f.geometry.coordinates[0] as Point[])

      it('has 12 features whose zone codes equal the zone list', () => {
        expect(collection.type).toBe('FeatureCollection')
        expect(collection.features).toHaveLength(12)
        expect(collection.features.map((f) => f.properties)).toEqual(council.zones)
        for (const f of collection.features) {
          expect(f.type).toBe('Feature')
          expect(f.geometry.type).toBe('Polygon')
          expect(f.geometry.coordinates).toHaveLength(1)
        }
      })

      it('has closed, anticlockwise rings with slightly irregular edges', () => {
        for (const ring of rings) {
          expect(ring.length).toBe(9)
          expect(ring.at(-1)).toEqual(ring[0])
          expect(area(ring)).toBeGreaterThan(0)
          expect(new Set(ring.map(([x]) => x)).size).toBeGreaterThan(4)
          expect(new Set(ring.map(([, y]) => y)).size).toBeGreaterThan(4)
        }
      })

      it('stays in a small made-up box in the sea', () => {
        for (const [lon, lat] of rings.flat()) {
          expect(lon).toBeGreaterThan(0.4)
          expect(lon).toBeLessThan(0.9)
          expect(lat).toBeGreaterThan(49.95)
          expect(lat).toBeLessThan(50.2)
        }
      })

      it('has polygons that do not overlap', () => {
        const xs = rings.flat().map(([x]) => x)
        const ys = rings.flat().map(([, y]) => y)
        const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
        const hits = new Array<number>(rings.length).fill(0)
        let covered = 0
        const n = 120
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            const p: Point = [minX + ((i + 0.37) / n) * (maxX - minX), minY + ((j + 0.61) / n) * (maxY - minY)]
            const inside = rings.flatMap((ring, k) => (contains(ring, p) ? [k] : []))
            expect(inside.length).toBeLessThanOrEqual(1)
            if (inside[0] !== undefined) {
              hits[inside[0]] = (hits[inside[0]] ?? 0) + 1
              covered += 1
            }
          }
        }
        for (const h of hits) expect(h).toBeGreaterThan(200)
        // Neighbours share their edges, so the wards fill most of the box.
        expect(covered / (n * n)).toBeGreaterThan(0.75)
      })
    })
  }

  it('is the same on each call, and differs between councils', () => {
    expect(JSON.stringify(boundaryGeoJson('council-a'))).toBe(JSON.stringify(boundaryGeoJson('council-a')))
    const a = boundaries['council-a'].features[0]?.geometry.coordinates
    const c = boundaries['council-c'].features[0]?.geometry.coordinates
    expect(a).not.toEqual(c)
  })

  it('gives the showcase the council-a file', () => {
    expect(showcaseBoundary).toEqual(boundaries['council-a'])
  })

  it('keeps the canary in the council-b file only', () => {
    expect(JSON.stringify(boundaries['council-b'])).toContain(CANARY)
    expect(JSON.stringify(boundaries['council-a'])).not.toContain(CANARY)
    expect(JSON.stringify(boundaries['council-c'])).not.toContain(CANARY)
  })
})
