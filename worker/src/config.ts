// Reads and checks the Worker configuration. Any missing or bad value gives
// null, and the router answers 500 with no detail: it never allows.
import { snapshotIndexPath } from '@council/contracts'
import { parseCouncilMap, type CouncilMap } from './council-map'
import type { AssetsFetcher, Env, SnapshotStore, UploadStore } from './types'

/**
 * Where the council and role come from. Exactly one source; never a fallback
 * from one to the other.
 * - token_claims: the `council_id` and `council_role` claims of the token.
 * - email_map: COUNCIL_MAP, by the verified email or service token name.
 */
export type ClaimSource = 'token_claims' | 'email_map'

export type ClaimMode = { source: 'token_claims' } | { source: 'email_map'; map: CouncilMap }

export interface Config {
  teamDomain: string
  audience: string
  allowedCouncils: ReadonlySet<string>
  claims: ClaimMode
  /** Server upload flag (owner decision D-38). Off unless UPLOADS_ENABLED is exactly "true". */
  uploadsEnabled: boolean
  snapshots: SnapshotStore
  uploads: UploadStore
  assets: AssetsFetcher
}

const HOSTNAME = /^(?=.{4,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/
const AUDIENCE = /^[A-Za-z0-9._:-]{8,256}$/
const PLACEHOLDER = /replace[_-]?me/i

/** True when the id matches the contract safe-id pattern. */
export function isSafeId(id: string): boolean {
  try {
    snapshotIndexPath(id) // throws on an id that is not safe (contract SAFE_ID)
    return true
  } catch {
    return false
  }
}

function hasMethod(value: unknown, name: string): boolean {
  return typeof value === 'object' && value !== null && typeof (value as Record<string, unknown>)[name] === 'function'
}

export function readConfig(env: Env): Config | null {
  const { ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: aud, ALLOWED_COUNCILS: list } = env
  if (typeof domain !== 'string' || !HOSTNAME.test(domain) || PLACEHOLDER.test(domain)) return null
  if (typeof aud !== 'string' || !AUDIENCE.test(aud) || PLACEHOLDER.test(aud)) return null
  if (typeof list !== 'string') return null
  const councils = list
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c !== '')
  if (councils.length === 0 || !councils.every(isSafeId)) return null
  const allowedCouncils = new Set(councils)
  // CLAIM_SOURCE must be one of the two exact words. In email_map mode the
  // whole COUNCIL_MAP must be good. COUNCIL_MAP is not read in token_claims mode.
  let claims: ClaimMode
  if (env.CLAIM_SOURCE === 'token_claims') {
    claims = { source: 'token_claims' }
  } else if (env.CLAIM_SOURCE === 'email_map') {
    const map = parseCouncilMap(env.COUNCIL_MAP, allowedCouncils)
    if (!map) return null
    claims = { source: 'email_map', map }
  } else {
    return null
  }
  if (!hasMethod(env.SNAPSHOTS, 'get') || !hasMethod(env.UPLOADS, 'put') || !hasMethod(env.ASSETS, 'fetch')) return null
  // Any value other than the exact string "true" keeps uploads off.
  const uploadsEnabled = env.UPLOADS_ENABLED === 'true'
  if (uploadsEnabled && !hasMethod(env.UPLOADS, 'list')) return null
  return {
    teamDomain: domain,
    audience: aud,
    allowedCouncils,
    claims,
    uploadsEnabled,
    snapshots: env.SNAPSHOTS as SnapshotStore,
    uploads: env.UPLOADS as UploadStore,
    assets: env.ASSETS as AssetsFetcher,
  }
}
