// The ward polygons of the council, for the map of S7. Network code: it only
// reads, as source.ts does.
//
//   GET <base>data/<snapshot id>/boundary.geojson
//
// The path never names a council. In a deployment the Worker maps `/data/` to
// the folder of the council of the verified token. The file is checked before
// the map draws it: ward polygons only, with a ward code and a name, and each
// code is a ward of zones.json. A point (a pin), an address or any other
// property is an error, never a guess.
import { UNKNOWN_ZONE } from '@council/contracts'
import { useEffect, useState } from 'react'
import { assertSafeSnapshotId, SnapshotError } from './assertSnapshot'

export const BOUNDARY_FILE = 'boundary.geojson'

export type Position = [lon: number, lat: number]

export interface BoundaryFeature {
  type: 'Feature'
  properties: { zone_code: string; name: string }
  geometry: { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] }
}

export interface Boundary {
  type: 'FeatureCollection'
  features: BoundaryFeature[]
}

type Json = Record<string, unknown>

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(what: string): never {
  throw new SnapshotError(`${BOUNDARY_FILE}: ${what}`)
}

function onlyKeys(value: Json, keys: readonly string[], where: string): void {
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${where} has the property "${key}"`)
}

function assertPosition(value: unknown, where: string): void {
  const ok =
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    Math.abs(value[0] as number) <= 180 &&
    Math.abs(value[1] as number) <= 90
  if (!ok) fail(`${where} has a bad coordinate`)
}

function assertRing(value: unknown, where: string): void {
  if (!Array.isArray(value) || value.length < 4) fail(`${where} has a ring of fewer than four points`)
  value.forEach((p) => assertPosition(p, where))
  const first = value[0] as number[]
  const last = value[value.length - 1] as number[]
  if (first[0] !== last[0] || first[1] !== last[1]) fail(`${where} has a ring that is not closed`)
}

function assertPolygon(value: unknown, where: string): void {
  if (!Array.isArray(value) || value.length === 0) fail(`${where} is not a polygon`)
  value.forEach((ring) => assertRing(ring, where))
}

/** The /data/ address of the boundary file of one snapshot. */
export function boundaryUrl(snapshotId: string): string {
  assertSafeSnapshotId(snapshotId)
  return `${import.meta.env.BASE_URL}data/${snapshotId}/${BOUNDARY_FILE}`
}

/**
 * Checks the boundary file against the ward codes of zones.json.
 * - A FeatureCollection of Features, with no other key.
 * - Each geometry is a Polygon or a MultiPolygon. A point, a line or a
 *   collection is an error (no pins on the map).
 * - Each feature has the properties `zone_code` and `name` only (no address).
 * - Each code is a ward of zones.json, once. The code of the unknown area is
 *   never on the map.
 * - Each coordinate is a finite longitude and latitude; each ring is closed.
 */
export function assertBoundary(value: unknown, wardCodes: readonly string[]): Boundary {
  if (!isObject(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features)) {
    fail('the file is not a FeatureCollection')
  }
  onlyKeys(value, ['type', 'features'], 'the collection')
  const seen = new Set<string>()
  value.features.forEach((feature: unknown, i: number) => {
    const where = `feature ${i}`
    if (!isObject(feature) || feature.type !== 'Feature') fail(`${where} is not a Feature`)
    onlyKeys(feature, ['type', 'properties', 'geometry'], where)
    const { properties, geometry } = feature
    if (!isObject(properties)) fail(`${where} has no properties`)
    onlyKeys(properties, ['zone_code', 'name'], where)
    const code = properties.zone_code
    if (typeof code !== 'string' || typeof properties.name !== 'string') fail(`${where} has no ward code or name`)
    if (code === UNKNOWN_ZONE || !wardCodes.includes(code)) fail(`${where} is not a ward of zones.json`)
    if (seen.has(code)) fail(`${where} has a ward code twice`)
    seen.add(code)
    if (!isObject(geometry) || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) {
      fail(`${where} is not a ward polygon`)
    }
    onlyKeys(geometry, ['type', 'coordinates'], where)
    if (geometry.type === 'Polygon') assertPolygon(geometry.coordinates, where)
    else if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0) {
      geometry.coordinates.forEach((polygon: unknown) => assertPolygon(polygon, where))
    } else fail(`${where} is not a ward polygon`)
  })
  return value as unknown as Boundary
}

/** Reads and checks the boundary file. A reply that is not 2xx, or not JSON, is an error. */
export async function loadBoundary(snapshotId: string, wardCodes: readonly string[], signal?: AbortSignal): Promise<Boundary> {
  // No request method is set: the default is GET. No body is ever sent.
  const response = await fetch(boundaryUrl(snapshotId), {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { accept: 'application/geo+json, application/json' },
    signal,
  })
  if (!response.ok) fail(`the server answered ${response.status}`)
  let parsed: unknown
  try {
    parsed = await response.json()
  } catch (error) {
    if (signal?.aborted) throw error
    fail('the file is not JSON')
  }
  return assertBoundary(parsed, wardCodes)
}

export type BoundaryState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; boundary: Boundary }

/**
 * Loads the boundary of the snapshot. `retry` loads it again. When the screen
 * goes away, the request is cancelled.
 */
export function useBoundary(snapshotId: string, wardCodes: readonly string[]): { state: BoundaryState; retry: () => void } {
  const [state, setState] = useState<BoundaryState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const codes = wardCodes.join('\n')

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    loadBoundary(snapshotId, codes.split('\n'), controller.signal).then(
      (boundary) => {
        if (!controller.signal.aborted) setState({ status: 'ready', boundary })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [snapshotId, codes, attempt])

  return { state, retry: () => setAttempt((n) => n + 1) }
}
