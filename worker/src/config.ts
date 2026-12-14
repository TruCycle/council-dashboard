// Reads and checks the Worker configuration. Any missing or bad value gives
// null, and the router answers 500 with no detail: it never allows.
import {
  parseAccessKeyMap,
  parseServiceTokenMap,
  type AccessKeyEntry,
} from './access-keys'
import { parseEmailMap, type EmailMap } from './claims'
import { isSafeId, type Tenant } from './config-shared'
import type { AssetsFetcher, Env, SnapshotStore, UploadStore } from './types'

export { isSafeId }

export interface Config {
  teamDomain: string
  audience: string
  allowedCouncils: ReadonlySet<string>
  /** L3 stage 1: verified email → council (secret COUNCIL_EMAIL_MAP). Empty when not set. */
  emailMap: EmailMap
  /** Optional verified Service Token common_name → council (secret COUNCIL_SERVICE_TOKEN_MAP). Empty when not set. */
  serviceTokenMap: ReadonlyMap<string, Tenant>
  /** Default-off flag: enables HTTP Basic/Bearer hashed access keys alongside Access JWTs. */
  accessKeyAuthEnabled: boolean
  /** Parsed COUNCIL_ACCESS_KEYS when accessKeyAuthEnabled is true; otherwise null. */
  accessKeyMap: ReadonlyMap<string, AccessKeyEntry> | null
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
  const emailMap = parseEmailMap(env.COUNCIL_EMAIL_MAP, allowedCouncils)
  if (!emailMap) return null
  const serviceTokenMap = parseServiceTokenMap(env.COUNCIL_SERVICE_TOKEN_MAP, allowedCouncils)
  if (!serviceTokenMap) return null
  const accessKeyAuthEnabled = env.ACCESS_KEY_AUTH_ENABLED === 'true'
  const accessKeyMap = accessKeyAuthEnabled
    ? parseAccessKeyMap(env.COUNCIL_ACCESS_KEYS, allowedCouncils)
    : null
  if (accessKeyAuthEnabled && !accessKeyMap) return null
  if (!hasMethod(env.SNAPSHOTS, 'get') || !hasMethod(env.UPLOADS, 'put') || !hasMethod(env.ASSETS, 'fetch')) return null
  // Any value other than the exact string "true" keeps uploads off.
  const uploadsEnabled = env.UPLOADS_ENABLED === 'true'
  if (uploadsEnabled && !hasMethod(env.UPLOADS, 'list')) return null
  return {
    teamDomain: domain,
    audience: aud,
    allowedCouncils,
    emailMap,
    serviceTokenMap,
    accessKeyAuthEnabled,
    accessKeyMap,
    uploadsEnabled,
    snapshots: env.SNAPSHOTS as SnapshotStore,
    uploads: env.UPLOADS as UploadStore,
    assets: env.ASSETS as AssetsFetcher,
  }
}
