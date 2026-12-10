import type {
  Chain,
  CouncilData,
  Exports,
  FlyTipping,
  Flows,
  Funnel,
  Leaderboard,
  Manifest,
  Operations,
  Outcomes,
  Overview,
  Zones,
} from '@council/contracts'

/** One snapshot of one council: every file of contract v1, already parsed. */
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
  operations: Operations
}
