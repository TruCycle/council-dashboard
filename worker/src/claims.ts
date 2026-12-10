// The council and role of a request come from the verified token only.
//
// OPEN ITEM for package L3: this reads the claims at the top level of the
// Access token payload (`council_id`, `council_role` from the contract). Where
// Cloudflare Access puts a custom claim of the identity provider in a real
// token (top level, or under a nested object such as `custom`) must be
// confirmed with the Cloudflare docs and a real token. Change this one
// function only; every other part of the Worker uses its result.
import { COUNCIL_CLAIM, ROLE_CLAIM, ROLES, type Role } from '@council/contracts'
import { isSafeId } from './config'
import type { JwtPayload } from './jwt'

export interface Tenant {
  council: string
  role: Role
}

/**
 * Returns the council and role of a verified token, or null (403).
 * The council must be a string, match the contract safe-id pattern and be in
 * ALLOWED_COUNCILS. The role is `officer` when the claim is absent.
 */
export function councilFromClaims(payload: JwtPayload, allowed: ReadonlySet<string>): Tenant | null {
  const council = Object.hasOwn(payload, COUNCIL_CLAIM) ? payload[COUNCIL_CLAIM] : undefined
  if (typeof council !== 'string' || !isSafeId(council) || !allowed.has(council)) return null
  const rawRole = Object.hasOwn(payload, ROLE_CLAIM) ? payload[ROLE_CLAIM] : undefined
  if (rawRole === undefined) return { council, role: 'officer' }
  if (typeof rawRole !== 'string' || !(ROLES as readonly string[]).includes(rawRole)) return null
  return { council, role: rawRole as Role }
}
