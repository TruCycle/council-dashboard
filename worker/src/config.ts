// Reads and checks the Worker configuration. Any missing or bad value gives
// null, and the router answers 500 with no detail: it never allows.
import { snapshotIndexPath } from '@council/contracts'
import type { AssetsFetcher, Env, SnapshotStore, UploadStore } from './types'

export interface Config {
  teamDomain: string
  audience: string
  allowedCouncils: ReadonlySet<string>
  snapshots: SnapshotStore
  uploads: UploadStore
  uploadsEnabled: boolean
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
  if (!hasMethod(env.SNAPSHOTS, 'get') || !hasMethod(env.UPLOADS, 'put') || !hasMethod(env.ASSETS, 'fetch')) return null
  return {
    teamDomain: domain,
    audience: aud,
    allowedCouncils: new Set(councils),
    snapshots: env.SNAPSHOTS as SnapshotStore,
    uploads: env.UPLOADS as UploadStore,
    // Absent, false and malformed values all keep this capability off.
    uploadsEnabled: env.UPLOADS_ENABLED === 'true',
    assets: env.ASSETS as AssetsFetcher,
  }
}
