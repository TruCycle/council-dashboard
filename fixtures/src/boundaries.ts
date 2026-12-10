/**
 * The invented ward boundaries of the three councils.
 * See `boundary-grid.ts` for how a file is made.
 */
import { BOUNDARY_VERSION, makeWardBoundaries, type Position, type WardBoundaries } from './boundary-grid'
import { COUNCIL_A_BOUNDARY_ORIGIN } from './council-a'
import { councilById, type CouncilId } from './councils'

export { BOUNDARY_VERSION }
export type { Position, WardBoundaries, WardFeature } from './boundary-grid'

/** The south-west corner of the box of each council. Each box is in the sea. */
const ORIGINS: Record<CouncilId, Position> = {
  'council-a': COUNCIL_A_BOUNDARY_ORIGIN,
  'council-b': [0.7, 50.0],
  'council-c': [0.5, 50.1],
}

export function boundaryGeoJson(councilId: string): WardBoundaries {
  const council = councilById(councilId)
  return makeWardBoundaries(council, ORIGINS[council.id])
}

/** `boundaries[council]` is the content of `boundaries/<council>/v1.geojson`. */
export const boundaries: Record<CouncilId, WardBoundaries> = {
  'council-a': boundaryGeoJson('council-a'),
  'council-b': boundaryGeoJson('council-b'),
  'council-c': boundaryGeoJson('council-c'),
}
