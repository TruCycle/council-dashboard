/**
 * Invented ward boundaries: 12 polygons on an abstract 4 by 3 grid.
 * The corners and the mid-points of the edges are moved a little, so the
 * edges are not straight. Neighbours share their points, so no wards overlap.
 * The coordinates are in a small box in the sea. They show no real place.
 */
import { COUNCIL_IDS, councilById, type CouncilId, type FixtureZone } from './councils'
import { deriveSeed, mulberry32 } from './prng'

/** The version in `boundaryPath(council, BOUNDARY_VERSION)`. */
export const BOUNDARY_VERSION = 'v1'

export type Position = [lon: number, lat: number]

export interface WardFeature {
  type: 'Feature'
  properties: FixtureZone
  geometry: { type: 'Polygon'; coordinates: Position[][] }
}

export interface WardBoundaries {
  type: 'FeatureCollection'
  features: WardFeature[]
}

const COLS = 4
const ROWS = 3
const CELL_LON = 0.02
const CELL_LAT = 0.012

/** The south-west corner of the box of each council. */
const ORIGINS: Record<CouncilId, Position> = {
  'council-a': [0.5, 50.0],
  'council-b': [0.7, 50.0],
  'council-c': [0.5, 50.1],
}

const round5 = (n: number): number => Math.round(n * 1e5) / 1e5

export function boundaryGeoJson(councilId: string): WardBoundaries {
  const council = councilById(councilId)
  const [lon0, lat0] = ORIGINS[council.id]
  const rng = mulberry32(deriveSeed(7, 'boundaries', council.id))
  const jitter = (size: number, share: number): number => (rng.next() * 2 - 1) * size * share

  // Grid corners. Row 0 is the south edge.
  const corner = new Map<string, Position>()
  for (let j = 0; j <= ROWS; j++) {
    for (let i = 0; i <= COLS; i++) {
      corner.set(`${i},${j}`, [
        round5(lon0 + i * CELL_LON + jitter(CELL_LON, 0.16)),
        round5(lat0 + j * CELL_LAT + jitter(CELL_LAT, 0.16)),
      ])
    }
  }
  const at = (i: number, j: number): Position => corner.get(`${i},${j}`) as Position

  // One mid-point for each grid edge. The two wards on the edge share it.
  const mids = new Map<string, Position>()
  const mid = (i1: number, j1: number, i2: number, j2: number): Position => {
    const key = i1 < i2 || j1 < j2 ? `${i1},${j1}-${i2},${j2}` : `${i2},${j2}-${i1},${j1}`
    return mids.get(key) as Position
  }
  const addMid = (i1: number, j1: number, i2: number, j2: number): void => {
    const [a, b] = [at(i1, j1), at(i2, j2)]
    mids.set(`${i1},${j1}-${i2},${j2}`, [
      round5((a[0] + b[0]) / 2 + jitter(CELL_LON, 0.07)),
      round5((a[1] + b[1]) / 2 + jitter(CELL_LAT, 0.07)),
    ])
  }
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < COLS; i++) addMid(i, j, i + 1, j)
  for (let j = 0; j < ROWS; j++) for (let i = 0; i <= COLS; i++) addMid(i, j, i, j + 1)

  const features = council.zones.map((zone, n): WardFeature => {
    // Ward 1 is in the north-west. The wards run west to east, then south.
    const i = n % COLS
    const j = ROWS - 1 - Math.floor(n / COLS)
    // Anticlockwise, and closed: the last point is the first point.
    const ring: Position[] = [
      at(i, j),
      mid(i, j, i + 1, j),
      at(i + 1, j),
      mid(i + 1, j, i + 1, j + 1),
      at(i + 1, j + 1),
      mid(i + 1, j + 1, i, j + 1),
      at(i, j + 1),
      mid(i, j + 1, i, j),
      at(i, j),
    ].map(([lon, lat]): Position => [lon, lat])
    return {
      type: 'Feature',
      properties: { zone_code: zone.zone_code, name: zone.name },
      geometry: { type: 'Polygon', coordinates: [ring] },
    }
  })
  return { type: 'FeatureCollection', features }
}

/** `boundaries[council]` is the content of `boundaries/<council>/v1.geojson`. */
export const boundaries: Record<CouncilId, WardBoundaries> = {
  'council-a': boundaryGeoJson('council-a'),
  'council-b': boundaryGeoJson('council-b'),
  'council-c': boundaryGeoJson('council-c'),
}

if (Object.keys(boundaries).length !== COUNCIL_IDS.length) throw new Error('A boundary file is missing')
