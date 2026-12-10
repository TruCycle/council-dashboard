import { UNKNOWN_ZONE } from '@council/contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { standinBoundary, standinKg } from '../test/standinKg'
import { assertBoundary, BOUNDARY_FILE, boundaryUrl, loadBoundary } from './boundary'
import { SnapshotError } from './assertSnapshot'

const codes = standinKg.zones.zones.map((z) => z.zone_code)
const ID = standinKg.manifest.snapshot_id

function copy() {
  return structuredClone(standinBoundary) as unknown as { features: Record<string, unknown>[] } & Record<string, unknown>
}

afterEach(() => vi.restoreAllMocks())

describe('boundary file path', () => {
  it('is the boundary.geojson of the snapshot, under /data/, on the same origin', () => {
    expect(BOUNDARY_FILE).toBe('boundary.geojson')
    expect(boundaryUrl(ID)).toBe(`/data/${ID}/boundary.geojson`)
  })

  it('refuses a snapshot id that is not safe', () => {
    for (const bad of ['../x', 'A', 'https://example.org', '']) expect(() => boundaryUrl(bad)).toThrow(SnapshotError)
  })
})

describe('assertBoundary', () => {
  it('accepts the ward polygons of the stand-in', () => {
    const out = assertBoundary(standinBoundary, codes)
    expect(out.features.map((f) => f.properties.zone_code)).toEqual(codes)
  })

  it('refuses a file that is not a FeatureCollection', () => {
    expect(() => assertBoundary(null, codes)).toThrow(SnapshotError)
    expect(() => assertBoundary({ type: 'Feature' }, codes)).toThrow(SnapshotError)
    expect(() => assertBoundary({ type: 'FeatureCollection' }, codes)).toThrow(SnapshotError)
  })

  it('refuses a point, a line or any geometry other than a ward polygon (no pins)', () => {
    for (const geometry of [
      { type: 'Point', coordinates: [0.6, 49.9] },
      { type: 'MultiPoint', coordinates: [[0.6, 49.9]] },
      { type: 'LineString', coordinates: [[0.6, 49.9], [0.61, 49.9]] },
      { type: 'GeometryCollection', geometries: [] },
    ]) {
      const file = copy()
      file.features[0]!.geometry = geometry
      expect(() => assertBoundary(file, codes), geometry.type).toThrow(/polygon/)
    }
  })

  it('refuses a property other than the ward code and name (no address)', () => {
    const file = copy()
    ;(file.features[0]!.properties as Record<string, unknown>).address = '1 Sample Street'
    expect(() => assertBoundary(file, codes)).toThrow(/property/)
  })

  it('refuses a key on the collection or a feature that GeoJSON does not need', () => {
    const file = copy()
    file.crs = { type: 'name' }
    expect(() => assertBoundary(file, codes)).toThrow(SnapshotError)
    const other = copy()
    other.features[0]!.id = 'x'
    expect(() => assertBoundary(other, codes)).toThrow(SnapshotError)
  })

  it('refuses a coordinate that is not a finite longitude and latitude', () => {
    for (const bad of [[200, 49.9], [0.6, 95], [Number.NaN, 49.9], ['0.6', 49.9], [0.6]]) {
      const file = copy()
      ;(file.features[0]!.geometry as { coordinates: unknown[][] }).coordinates[0]![1] = bad
      expect(() => assertBoundary(file, codes), String(bad)).toThrow(/coordinate/)
    }
  })

  it('refuses an open ring, or a ring of fewer than four points', () => {
    const open = copy()
    const ring = (open.features[0]!.geometry as { coordinates: number[][][] }).coordinates[0]!
    ring[ring.length - 1] = [0.7, 49.95]
    expect(() => assertBoundary(open, codes)).toThrow(/ring/)
    const short = copy()
    ;(short.features[0]!.geometry as { coordinates: number[][][] }).coordinates[0] = [[0.6, 49.9], [0.62, 49.9], [0.6, 49.9]]
    expect(() => assertBoundary(short, codes)).toThrow(/ring/)
  })

  it('refuses a ward code that is not a ward of zones.json, the unknown area, or a code twice', () => {
    const other = copy()
    ;(other.features[0]!.properties as Record<string, unknown>).zone_code = 'a-w99'
    expect(() => assertBoundary(other, codes)).toThrow(/ward/)
    const unknown = copy()
    ;(unknown.features[0]!.properties as Record<string, unknown>).zone_code = UNKNOWN_ZONE
    expect(() => assertBoundary(unknown, codes)).toThrow(/ward/)
    const twice = copy()
    ;(twice.features[1]!.properties as Record<string, unknown>).zone_code = codes[0]
    expect(() => assertBoundary(twice, codes)).toThrow(/twice/)
  })

  it('accepts a MultiPolygon ward', () => {
    const file = copy()
    const polygon = (file.features[0]!.geometry as { coordinates: number[][][] }).coordinates
    file.features[0]!.geometry = { type: 'MultiPolygon', coordinates: [polygon] }
    expect(assertBoundary(file, codes).features[0]?.geometry.type).toBe('MultiPolygon')
  })
})

describe('loadBoundary', () => {
  it('reads one same-origin file with GET: no method, no body, same-origin credentials', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(standinBoundary)))
    const out = await loadBoundary(ID, codes)
    expect(out.features.length).toBe(codes.length)
    expect(spy).toHaveBeenCalledTimes(1)
    const [url, init] = spy.mock.calls[0]!
    expect(url).toBe(`/data/${ID}/boundary.geojson`)
    expect(init?.method).toBeUndefined()
    expect(init?.body).toBeUndefined()
    expect(init?.credentials).toBe('same-origin')
  })

  it('rejects with a SnapshotError when the server answers an error or the file is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('no', { status: 404 }))
    await expect(loadBoundary(ID, codes)).rejects.toBeInstanceOf(SnapshotError)
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{not json'))
    await expect(loadBoundary(ID, codes)).rejects.toBeInstanceOf(SnapshotError)
  })
})
