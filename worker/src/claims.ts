// The council and role of a request come from the verified token only, by
// ONE source that the configuration names (CLAIM_SOURCE). There is no
// fallback from one source to the other.
//
// - "email_map" (the staging mode). Cloudflare Access with one-time PIN
//   (email) login gives a token with the identity only (`email`), no council
//   claim; attributes of an identity provider, when present, are nested (for
//   example under `custom`). So the Worker reads the council and role from the
//   COUNCIL_MAP secret, by the verified `email`, or by `common_name` for an
//   Access service token. Every council or role claim in the token is
//   ignored. See council-map.ts.
// - "token_claims". The `council_id` and `council_role` claims at the top
//   level of the payload (contract names). It stays for a future identity
//   provider. OPEN ITEM (package L3): before it is used, confirm where that
//   provider puts the claims (top level or nested, such as `custom`) with a
//   real token, and change councilFromClaims only.
import { COUNCIL_CLAIM, ROLE_CLAIM, ROLES, type Role } from '@council/contracts'
import { isSafeId, type Config } from './config'
import { tenantFromCouncilMap } from './council-map'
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

/**
 * The tenant of a verified token, from the one claim source of the
 * configuration (CLAIM_SOURCE), or null (403). No fallback between sources.
 */
export function tenantFromPayload(payload: JwtPayload, config: Pick<Config, 'claims' | 'allowedCouncils'>): Tenant | null {
  switch (config.claims.source) {
    case 'token_claims':
      return councilFromClaims(payload, config.allowedCouncils)
    case 'email_map':
      return tenantFromCouncilMap(payload, config.claims.map)
    default:
      return null
  }
}
