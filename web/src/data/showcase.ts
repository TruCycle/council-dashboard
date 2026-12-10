import type {
  Chain,
  CouncilData,
  Exports,
  FlyTipping,
  Flows,
  Funnel,
  Leaderboard,
  Manifest,
  Outcomes,
  Overview,
  Zones,
} from '@council/contracts'

/**
 * One snapshot of one council: every council file of contract v1, already
 * parsed. operations.json is not here: only role staff may read it (see
 * `loadOperations`).
 */
export interface Showcase {
  manifest: Manifest
  overview: Overview
  outcomes: Outcomes
  funnel: Funnel
  flows: Flows
  zones: Zones
  flytipping: FlyTipping
  chain: Chain
  leaderboard: Leaderboard
  councilData: CouncilData
  exports: Exports
}
