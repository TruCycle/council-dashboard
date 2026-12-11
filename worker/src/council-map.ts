// COUNCIL_MAP: the council and role of each person (email) and each Access
// service token (common_name), for CLAIM_SOURCE = "email_map".
//
// The map is a Worker secret set by the owner (`wrangler secret put
// COUNCIL_MAP`). It is never committed and never logged: no function here
// writes a log, and an error never carries an email, a name or the map.
//
// Format (JSON text):
//   [
//     { "email": "officer.one@example.com", "council": "council-a", "role": "officer" },
//     { "service_token": "abc123.access",   "council": "council-b", "role": "officer" }
//   ]
// Each entry has exactly one of `email` or `service_token`, plus `council` and
// `role`, and no other key. A key repeated in one object (also when it is
// written with a JSON escape, such as `"\u0063ouncil"`) makes the map bad:
// JSON.parse would keep only the last value. Any bad entry makes the WHOLE map bad (null), and
// the Worker then answers 500 to every request: no partial use.
import type { Role } from '@council/contracts'
import type { Tenant } from './claims'
import { isSafeId } from './config'
import type { JwtPayload } from './jwt'

/** The most entries in one map. A longer map is bad. */
export const COUNCIL_MAP_MAX_ENTRIES = 500
/** The longest COUNCIL_MAP text that is parsed (bytes of UTF-16 code units). */
const MAX_TEXT_LENGTH = 256 * 1024
const MAX_KEY_LENGTH = 254

const MAP_ROLES: readonly Role[] = ['officer', 'staff']

/**
 * An email key: printable ASCII with no space, no upper case letter and no
 * `*`; one `@`; a non-empty local part; a domain of lower case labels with at
 * least one dot. No domain entries, no wildcards, no normalisation.
 */
const EMAIL_KEY = /^[!#-)+-?^-~]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/
/** A service token common_name: printable ASCII, no space. */
const SERVICE_TOKEN_KEY = /^[!-~]+$/
/** ASCII white space at the start or the end (space, tab, CR, LF, VT, FF). */
const ASCII_SPACE_AROUND = /^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g
/** Printable ASCII, no space. */
const PRINTABLE_ASCII = /^[!-~]+$/

export interface CouncilMap {
  /** Email (lower case) → tenant. */
  emails: ReadonlyMap<string, Tenant>
  /** Service token common_name (exact) → tenant. */
  serviceTokens: ReadonlyMap<string, Tenant>
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readEntry(raw: unknown, allowed: ReadonlySet<string>): { space: 'email' | 'service_token'; key: string; tenant: Tenant } | null {
  if (!isPlainObject(raw)) return null
  const keys = Object.keys(raw)
  if (keys.length !== 3) return null
  const hasEmail = Object.hasOwn(raw, 'email')
  const hasService = Object.hasOwn(raw, 'service_token')
  if (hasEmail === hasService) return null
  if (!Object.hasOwn(raw, 'council') || !Object.hasOwn(raw, 'role')) return null

  const { council, role } = raw
  if (typeof council !== 'string' || !isSafeId(council) || !allowed.has(council)) return null
  if (typeof role !== 'string' || !(MAP_ROLES as readonly string[]).includes(role)) return null
  const tenant: Tenant = { council, role: role as Role }

  if (hasEmail) {
    const email = raw.email
    if (typeof email !== 'string' || email.length > MAX_KEY_LENGTH || !EMAIL_KEY.test(email)) return null
    return { space: 'email', key: email, tenant }
  }
  const name = raw.service_token
  if (typeof name !== 'string' || name.length > MAX_KEY_LENGTH || !SERVICE_TOKEN_KEY.test(name)) return null
  return { space: 'service_token', key: name, tenant }
}

const WHITESPACE = new Set([' ', '\t', '\n', '\r'])

/**
 * True when one JSON object in `text` has the same key twice, at any depth.
 * Keys are compared after JSON decoding, so `"council"` and `"\u0063ouncil"`
 * are the same key. The same key in two objects, or at two levels, is not a
 * repeat.
 *
 * `text` must be valid JSON (JSON.parse has accepted it). This is a small
 * tokenizer: it tracks one set of keys for each open object; a string is a key
 * when it is the first token of an object member (after `{` or `,` inside an
 * object); every string, key or value, is skipped as a whole, so a brace,
 * bracket, comma, colon or quote inside a string is never read as structure.
 */
export function hasDuplicateKey(text: string): boolean {
  // One entry for each open object or array: the keys seen so far in an
  // object, or null for an array.
  const stack: (Set<string> | null)[] = []
  // True when the next string is a key: just after `{` or after `,` in an object.
  let expectKey = false
  let i = 0
  while (i < text.length) {
    const c = text[i]!
    if (c === '"') {
      // Find the closing quote: a backslash always escapes the next character.
      let end = i + 1
      while (text[end] !== '"') {
        if (end >= text.length) return true // not valid JSON: treat as bad
        end += text[end] === '\\' ? 2 : 1
      }
      const top = stack[stack.length - 1]
      if (expectKey && top) {
        const key = JSON.parse(text.slice(i, end + 1)) as string
        if (top.has(key)) return true
        top.add(key)
        expectKey = false
      }
      i = end + 1
      continue
    }
    if (c === '{') {
      stack.push(new Set())
      expectKey = true
    } else if (c === '[') {
      stack.push(null)
      expectKey = false
    } else if (c === '}' || c === ']') {
      stack.pop()
      expectKey = false
    } else if (c === ',') {
      expectKey = stack[stack.length - 1] != null
    } else if (c === ':') {
      expectKey = false
    } else if (!WHITESPACE.has(c)) {
      // A number, true, false or null: no key, no structure.
      expectKey = false
    }
    i += 1
  }
  return false
}

/**
 * Parses COUNCIL_MAP. Returns null when the value is not text, is not a JSON
 * array of good entries, is empty, is longer than COUNCIL_MAP_MAX_ENTRIES, has
 * a council that is not in `allowed`, has a key repeated in one object, or
 * has a duplicate email or service token. Null means a bad configuration: the Worker answers 500.
 */
export function parseCouncilMap(text: unknown, allowed: ReadonlySet<string>): CouncilMap | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_TEXT_LENGTH) return null
  let list: unknown
  try {
    list = JSON.parse(text)
  } catch {
    return null
  }
  // JSON.parse keeps the last of two equal keys: refuse the map instead.
  if (hasDuplicateKey(text)) return null
  if (!Array.isArray(list) || list.length === 0 || list.length > COUNCIL_MAP_MAX_ENTRIES) return null
  const emails = new Map<string, Tenant>()
  const serviceTokens = new Map<string, Tenant>()
  for (const raw of list) {
    const entry = readEntry(raw, allowed)
    if (!entry) return null
    const space = entry.space === 'email' ? emails : serviceTokens
    if (space.has(entry.key)) return null
    space.set(entry.key, entry.tenant)
  }
  return { emails, serviceTokens }
}

/**
 * The tenant of a verified token in email_map mode, or null (403).
 * Every council or role claim of the token is ignored.
 * - A token with an `email` claim is looked up by that email only: ASCII
 *   white space trimmed, printable ASCII, then lower case. A non-ASCII email never matches (no
 *   look-alike that lower cases to an ASCII address).
 * - A token with no `email` claim and a string `common_name` (a service token)
 *   is looked up by that exact name in the service token key space.
 * - Anything else is null. There is no fallback to the token claims.
 */
export function tenantFromCouncilMap(payload: JwtPayload, map: CouncilMap): Tenant | null {
  if (Object.hasOwn(payload, 'email')) {
    const raw = payload.email
    if (typeof raw !== 'string') return null
    // ASCII white space only: String.prototype.trim also removes Unicode
    // space (U+00A0, U+FEFF, U+2028, U+3000), and a claim with one must not
    // match (review 8 m-1).
    const trimmed = raw.replace(ASCII_SPACE_AROUND, '')
    if (!PRINTABLE_ASCII.test(trimmed)) return null
    return map.emails.get(trimmed.toLowerCase()) ?? null
  }
  if (Object.hasOwn(payload, 'common_name')) {
    const name = payload.common_name
    if (typeof name !== 'string') return null
    return map.serviceTokens.get(name) ?? null
  }
  return null
}
