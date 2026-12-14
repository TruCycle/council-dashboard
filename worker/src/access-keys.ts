// Worker-side access key authentication and Cloudflare Access service-token
// mapping. Neither reads or writes cookies, neither trusts a path/query/form
// field, and any invalid configuration fails closed (500).
import { COUNCIL_CLAIM, ROLE_CLAIM, ROLES, type Role } from '@council/contracts'
import { isSafeId, type Tenant } from './config-shared'
import type { JwtPayload } from './jwt'

const MAX_MAP_LENGTH = 32_768
const MAX_AUTH_HEADER_LENGTH = 1024
const PRINTABLE_ASCII = /^[\x21-\x7e]+$/
const SERVICE_CLIENT_ID = /^[A-Za-z0-9._:-]{4,128}$/
const KEY_ID = /^[a-z0-9][a-z0-9_-]{1,63}$/
const SECRET_VALUE = /^[A-Za-z0-9_-]{32,256}$/
const SHA256_HEX = /^[0-9a-f]{64}$/
const EXPIRY_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const DUMMY_ZERO_DIGEST = new Uint8Array(32)
const enc = new TextEncoder()
const dec = new TextDecoder('utf-8', { fatal: true })

export interface AccessKeyEntry {
  keyId: string
  secretSha256: Uint8Array
  tenant: Tenant
  expiresAtMs: number
}

/** Trims ASCII space, tab and CR only (never Unicode whitespace like NBSP). */
function trimAsciiSpace(value: string): string {
  return value.replace(/^[\x20\t\r]+|[\x20\t\r]+$/g, '')
}

function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value)
}

function parseCouncilAndRole(rawTarget: string, allowed: ReadonlySet<string>): Tenant | null {
  const parts = trimAsciiSpace(rawTarget).split(':')
  if (parts.length > 2) return null
  const council = parts[0] ?? ''
  const role = parts[1] ?? 'officer'
  if (!isSafeId(council) || !allowed.has(council) || !isRole(role)) return null
  return { council, role }
}

function decodeHex32(hex: string): Uint8Array | null {
  if (!SHA256_HEX.test(hex)) return null
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function parseStrictUtcIso(iso: string): number | null {
  if (!EXPIRY_UTC.test(iso)) return null
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return null
  // Reject calendar rollovers such as 2026-02-30T00:00:00Z.
  if (`${new Date(ms).toISOString().slice(0, 19)}Z` !== iso) return null
  return ms
}

/**
 * Parses COUNCIL_SERVICE_TOKEN_MAP: entries split by `;` or new lines, each
 * `<client_id>=<council>[:<role>]` where `<client_id>` is the Cloudflare
 * Access Service Token `common_name` (exact case-sensitive printable ASCII).
 * Absent or ASCII-blank raw text gives an empty map. Malformed or duplicate
 * entries return null so readConfig fails closed (500).
 */
export function parseServiceTokenMap(
  raw: unknown,
  allowed: ReadonlySet<string>,
): ReadonlyMap<string, Tenant> | null {
  const map = new Map<string, Tenant>()
  if (raw === undefined || raw === null) return map
  if (typeof raw !== 'string' || raw.length > MAX_MAP_LENGTH) return null
  for (const entry of raw.split(/[;\n]/)) {
    const line = trimAsciiSpace(entry)
    if (line === '') continue
    const eq = line.indexOf('=')
    if (eq <= 0) return null
    const clientId = trimAsciiSpace(line.slice(0, eq))
    if (!PRINTABLE_ASCII.test(clientId) || !SERVICE_CLIENT_ID.test(clientId)) return null
    if (map.has(clientId)) return null
    const tenant = parseCouncilAndRole(line.slice(eq + 1), allowed)
    if (!tenant) return null
    map.set(clientId, tenant)
  }
  return map
}

/**
 * Resolves tenant from a verified Cloudflare Access Service Token payload.
 * Matches only when the token has no user `council_id`, `council_role`, or
 * `email` claims, has an empty `sub`, and carries a string `common_name`
 * matching an allowed entry in `COUNCIL_SERVICE_TOKEN_MAP`.
 */
export function councilFromServiceToken(
  payload: JwtPayload,
  allowed: ReadonlySet<string>,
  map: ReadonlyMap<string, Tenant>,
): Tenant | null {
  if (map.size === 0) return null
  if (
    Object.hasOwn(payload, COUNCIL_CLAIM) ||
    Object.hasOwn(payload, ROLE_CLAIM) ||
    Object.hasOwn(payload, 'email')
  ) {
    return null
  }
  const sub = Object.hasOwn(payload, 'sub') ? payload.sub : undefined
  if (sub !== '') return null
  const commonName = Object.hasOwn(payload, 'common_name') ? payload.common_name : undefined
  if (typeof commonName !== 'string' || !PRINTABLE_ASCII.test(commonName)) return null
  const tenant = map.get(commonName)
  if (!tenant || !allowed.has(tenant.council)) return null
  return tenant
}

/**
 * Parses COUNCIL_ACCESS_KEYS when ACCESS_KEY_AUTH_ENABLED is `"true"`.
 * Format (split by `;` or new lines):
 *   `<key_id>:<sha256_hex>=<council>[:<role>]@<YYYY-MM-DDTHH:MM:SSZ>`
 * Requires at least one valid entry; missing, blank, duplicate, or malformed
 * config returns null (fail closed 500).
 */
export function parseAccessKeyMap(
  raw: unknown,
  allowed: ReadonlySet<string>,
): ReadonlyMap<string, AccessKeyEntry> | null {
  if (typeof raw !== 'string' || raw.length > MAX_MAP_LENGTH) return null
  const map = new Map<string, AccessKeyEntry>()
  for (const entry of raw.split(/[;\n]/)) {
    const line = trimAsciiSpace(entry)
    if (line === '') continue
    const eq = line.indexOf('=')
    if (eq <= 0) return null
    const lhs = trimAsciiSpace(line.slice(0, eq))
    const rhs = trimAsciiSpace(line.slice(eq + 1))

    const colon = lhs.indexOf(':')
    if (colon <= 0 || lhs.indexOf(':', colon + 1) !== -1) return null
    const keyId = lhs.slice(0, colon)
    const digest = decodeHex32(lhs.slice(colon + 1))
    if (!KEY_ID.test(keyId) || !digest || map.has(keyId)) return null

    const at = rhs.indexOf('@')
    if (at <= 0 || rhs.indexOf('@', at + 1) !== -1) return null
    const tenant = parseCouncilAndRole(rhs.slice(0, at), allowed)
    const expiresAtMs = parseStrictUtcIso(rhs.slice(at + 1))
    if (!tenant || expiresAtMs === null) return null

    map.set(keyId, { keyId, secretSha256: digest, tenant, expiresAtMs })
  }
  return map.size > 0 ? map : null
}

function parseAuthorizationHeader(headerValue: string): { keyId: string; secret: string } | null {
  if (headerValue.length === 0 || headerValue.length > MAX_AUTH_HEADER_LENGTH) return null
  if (!/^[\x20-\x7e]+$/.test(headerValue)) return null
  const match = /^(bearer|basic)[\x20]+(\S+)$/i.exec(headerValue)
  if (!match) return null
  const scheme = match[1]!.toLowerCase()
  const credential = match[2]!

  if (scheme === 'bearer') {
    const dot = credential.indexOf('.')
    if (dot <= 0) return null
    const keyId = credential.slice(0, dot)
    const secret = credential.slice(dot + 1)
    if (!KEY_ID.test(keyId) || !SECRET_VALUE.test(secret)) return null
    return { keyId, secret }
  }

  // Basic base64(keyId:secret)
  if (credential.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(credential)) return null
  let decoded: string
  try {
    const bin = atob(credential)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    decoded = dec.decode(bytes)
  } catch {
    return null
  }
  const colon = decoded.indexOf(':')
  if (colon <= 0) return null
  const keyId = decoded.slice(0, colon)
  const secret = decoded.slice(colon + 1)
  if (!KEY_ID.test(keyId) || !SECRET_VALUE.test(secret)) return null
  return { keyId, secret }
}

/**
 * Verifies an HTTP Authorization header (`Bearer <key_id>.<secret>` or
 * `Basic base64(<key_id>:<secret>)`) against hashed secrets in memory.
 * Uses constant-time 32-byte digest comparison even when key_id is absent.
 */
export async function verifyAccessKeyAuthorization(
  headerValue: string | null,
  map: ReadonlyMap<string, AccessKeyEntry>,
  allowed: ReadonlySet<string>,
  nowMs: number,
): Promise<Tenant | null> {
  if (headerValue === null) return null
  const parsed = parseAuthorizationHeader(headerValue)
  if (!parsed) return null

  const entry = map.get(parsed.keyId)
  const target = entry ? entry.secretSha256 : DUMMY_ZERO_DIGEST
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(parsed.secret)))

  let diff = 0
  for (let i = 0; i < 32; i++) {
    diff |= digest[i]! ^ target[i]!
  }

  if (!entry || diff !== 0) return null
  if (!Number.isFinite(nowMs) || nowMs >= entry.expiresAtMs) return null
  if (!allowed.has(entry.tenant.council)) return null
  return entry.tenant
}
