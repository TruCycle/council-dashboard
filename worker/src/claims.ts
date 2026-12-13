// The council and role of a request come from the verified token only.
//
// L3 (owner decision 12 Dec 2026, "both, in stages"):
// - Stage 2 (each council's own login): a `council_id` claim at the top level
//   of the Access token. When the claim is present it always decides; a bad
//   claim is 403 and never falls back to the email map.
// - Stage 1 (pilots, email one-time PIN): with no claim, the verified `email`
//   claim of the token is looked up in COUNCIL_EMAIL_MAP (a Worker secret set
//   by the owner, never in the repo). Exact address first, then an exact
//   `@domain` entry; an exact address wins even when its domain entry names
//   another council. Subdomains do not match. Only printable ASCII matches.
// DEPLOYMENT GATE (security review, 12 Dec 2026): the Worker cannot tell which
// login method made the `email` claim. Set COUNCIL_EMAIL_MAP only while the
// Access application allows the One-time PIN login method alone, or after a
// real token from every other identity provider has proved a top-level
// council_id. Before stage 2, confirm where Access puts custom IdP claims
// (top level or under `custom`) and change this file if needed.
// Every other part of the Worker uses the result of councilFromClaims only.
import { COUNCIL_CLAIM, ROLE_CLAIM, ROLES, type Role } from '@council/contracts'
import { isSafeId } from './config'
import type { JwtPayload } from './jwt'

export interface Tenant {
  council: string
  role: Role
}

export interface EmailMap {
  /** Exact address (lower case) → tenant. */
  emails: Map<string, Tenant>
  /** Exact domain (lower case, no @) → tenant. */
  domains: Map<string, Tenant>
}

const LOCAL_PART = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/
const DOMAIN = /^(?=.{4,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/
const MAX_MAP_LENGTH = 32_768
/** Printable ASCII only. Checked before lower-casing: toLowerCase maps some
 *  non-ASCII letters (for example U+212A KELVIN SIGN) to ASCII ones. */
const PRINTABLE_ASCII = /^[\x21-\x7e]+$/
/** ASCII white space at either end. String.prototype.trim also removes
 *  Unicode space (U+00A0, U+FEFF, U+2028, U+3000). A claim or a map line
 *  with one of those must not match (review 8 m-1). */
const ASCII_SPACE_AROUND = /^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g

function asciiTrim(value: string): string {
  return value.replace(ASCII_SPACE_AROUND, '')
}

function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value)
}

/** Splits a normalized address into local part and domain, or null. */
function splitEmail(value: string): [string, string] | null {
  const parts = value.split('@')
  if (parts.length !== 2) return null
  const [local, domain] = parts as [string, string]
  if (!LOCAL_PART.test(local) || !DOMAIN.test(domain)) return null
  return [local, domain]
}

/**
 * Reads COUNCIL_EMAIL_MAP: entries split by `;` or new lines, each
 * `address=council` or `@domain=council`, with an optional `:role`.
 * Absent or blank gives an empty map. Any bad entry gives null, so the
 * config is invalid and the Worker answers 500 (it never allows).
 */
export function parseEmailMap(raw: unknown, allowed: ReadonlySet<string>): EmailMap | null {
  const map: EmailMap = { emails: new Map(), domains: new Map() }
  if (raw === undefined || raw === null) return map
  if (typeof raw !== 'string' || raw.length > MAX_MAP_LENGTH) return null
  for (const entry of raw.split(/[;\n]/)) {
    const line = asciiTrim(entry)
    if (line === '') continue
    const eq = line.indexOf('=')
    if (eq <= 0) return null
    const rawKey = asciiTrim(line.slice(0, eq))
    if (!PRINTABLE_ASCII.test(rawKey)) return null
    const key = rawKey.toLowerCase()
    const [council = '', role = 'officer', ...rest] = asciiTrim(line.slice(eq + 1)).split(':')
    if (rest.length > 0 || !isSafeId(council) || !allowed.has(council) || !isRole(role)) return null
    const tenant: Tenant = { council, role }
    if (key.startsWith('@')) {
      const domain = key.slice(1)
      if (!DOMAIN.test(domain) || map.domains.has(domain)) return null
      map.domains.set(domain, tenant)
    } else {
      if (!splitEmail(key) || map.emails.has(key)) return null
      map.emails.set(key, tenant)
    }
  }
  return map
}

function councilFromEmail(payload: JwtPayload, map: EmailMap | undefined): Tenant | null {
  if (!map || (map.emails.size === 0 && map.domains.size === 0)) return null
  const raw = Object.hasOwn(payload, 'email') ? payload.email : undefined
  if (typeof raw !== 'string') return null
  const trimmed = asciiTrim(raw)
  if (!PRINTABLE_ASCII.test(trimmed)) return null
  const email = trimmed.toLowerCase()
  const parts = splitEmail(email)
  if (!parts) return null
  return map.emails.get(email) ?? map.domains.get(parts[1]) ?? null
}

/**
 * Returns the council and role of a verified token, or null (403).
 * With a `council_id` claim: the claim must be a string, match the contract
 * safe-id pattern and be in ALLOWED_COUNCILS; the role is `officer` when the
 * role claim is absent. With no claim: the email map, if any.
 */
export function councilFromClaims(payload: JwtPayload, allowed: ReadonlySet<string>, emailMap?: EmailMap): Tenant | null {
  if (!Object.hasOwn(payload, COUNCIL_CLAIM)) {
    const tenant = councilFromEmail(payload, emailMap)
    return tenant && allowed.has(tenant.council) ? tenant : null
  }
  const council = payload[COUNCIL_CLAIM]
  if (typeof council !== 'string' || !isSafeId(council) || !allowed.has(council)) return null
  const rawRole = Object.hasOwn(payload, ROLE_CLAIM) ? payload[ROLE_CLAIM] : undefined
  if (rawRole === undefined) return { council, role: 'officer' }
  if (typeof rawRole !== 'string' || !isRole(rawRole)) return null
  return { council, role: rawRole }
}
