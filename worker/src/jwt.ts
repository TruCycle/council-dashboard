// Verifies the Cloudflare Access token with WebCrypto. RS256 only.
//
// The Worker checks the token on every request, even though Access sits in
// front of it (defence in depth). Any failure is "invalid"; a key set that
// cannot be fetched is "unavailable". Neither ever allows.

/** Allowed clock difference for exp, nbf and iat, in seconds. */
export const CLOCK_SKEW_SECONDS = 60
/** How long a fetched key set is used before it is fetched again. */
export const JWKS_TTL_MS = 5 * 60_000
/** An unknown kid makes a new fetch at most this often (key rotation). */
export const JWKS_MIN_REFRESH_MS = 30_000
const MAX_TOKEN_LENGTH = 8192

/** Fetches the JSON key set at `url`. Injected so tests make no network call. */
export type JwksFetcher = (url: string) => Promise<unknown>

export type JwtPayload = Record<string, unknown>

export type VerifyResult = { ok: true; payload: JwtPayload } | { ok: false; reason: 'invalid' | 'unavailable' }

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const

export function certsUrl(teamDomain: string): string {
  return `https://${teamDomain}/cdn-cgi/access/certs`
}

class JwksUnavailable extends Error {}

interface CacheEntry {
  url: string
  keys: Map<string, CryptoKey>
  fetchedAt: number
}

/** In-memory cache of the team's public keys, per Worker isolate. */
export class JwksCache {
  private entry: CacheEntry | null = null

  constructor(
    private readonly fetcher: JwksFetcher,
    private readonly now: () => number,
    private readonly ttlMs: number = JWKS_TTL_MS,
  ) {}

  /** The key for `kid`, or null. Throws JwksUnavailable if the fetch fails. */
  async key(url: string, kid: string): Promise<CryptoKey | null> {
    let entry = this.entry
    if (!entry || entry.url !== url || this.now() - entry.fetchedAt >= this.ttlMs) entry = await this.load(url)
    if (!entry.keys.has(kid) && this.now() - entry.fetchedAt >= JWKS_MIN_REFRESH_MS) entry = await this.load(url)
    return entry.keys.get(kid) ?? null
  }

  private async load(url: string): Promise<CacheEntry> {
    let json: unknown
    try {
      json = await this.fetcher(url)
    } catch {
      throw new JwksUnavailable()
    }
    const list = (json as { keys?: unknown } | null)?.keys
    if (!Array.isArray(list)) throw new JwksUnavailable()
    const keys = new Map<string, CryptoKey>()
    for (const jwk of list as Record<string, unknown>[]) {
      if (typeof jwk !== 'object' || jwk === null) continue
      const { kty, kid, alg, use, n, e } = jwk
      if (kty !== 'RSA' || typeof kid !== 'string' || typeof n !== 'string' || typeof e !== 'string') continue
      if (alg !== undefined && alg !== 'RS256') continue
      if (use !== undefined && use !== 'sig') continue
      try {
        const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n, e, alg: 'RS256', ext: true }, RS256, false, [
          'verify',
        ])
        keys.set(kid, key)
      } catch {
        // A key that does not import is skipped.
      }
    }
    const entry = { url, keys, fetchedAt: this.now() }
    this.entry = entry
    return entry
  }
}

const B64URL = /^[A-Za-z0-9_-]+$/

function decodeB64url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!B64URL.test(text) || text.length % 4 === 1) return null
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
  try {
    const bin = atob(b64)
    const out = new Uint8Array(new ArrayBuffer(bin.length))
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function decodeJsonObject(text: string): Record<string, unknown> | null {
  const bytes = decodeB64url(text)
  if (!bytes) return null
  try {
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    return value as Record<string, unknown>
  } catch {
    return null
  }
}

export interface VerifyOptions {
  teamDomain: string
  audience: string
  keys: JwksCache
  nowSeconds: number
}

function own(obj: Record<string, unknown>, name: string): unknown {
  return Object.hasOwn(obj, name) ? obj[name] : undefined
}

function checkClaims(payload: JwtPayload, options: VerifyOptions): boolean {
  const now = options.nowSeconds
  if (own(payload, 'iss') !== `https://${options.teamDomain}`) return false
  const aud = own(payload, 'aud')
  const audiences = typeof aud === 'string' ? [aud] : Array.isArray(aud) ? aud : []
  if (!audiences.some((a) => a === options.audience)) return false
  const exp = own(payload, 'exp')
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= now - CLOCK_SKEW_SECONDS) return false
  for (const name of ['nbf', 'iat']) {
    const value = own(payload, name)
    if (value === undefined) continue
    if (typeof value !== 'number' || !Number.isFinite(value) || value > now + CLOCK_SKEW_SECONDS) return false
  }
  return true
}

const INVALID: VerifyResult = { ok: false, reason: 'invalid' }

/** Verifies an Access token. Returns its claims only when every check passes. */
export async function verifyAccessJwt(token: string, options: VerifyOptions): Promise<VerifyResult> {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return INVALID
  const parts = token.split('.')
  if (parts.length !== 3) return INVALID
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string]
  const header = decodeJsonObject(rawHeader)
  const payload = decodeJsonObject(rawPayload)
  const signature = decodeB64url(rawSignature)
  if (!header || !payload || !signature) return INVALID
  // RS256 only: `none`, HS*, PS*, ES* and every other label are refused.
  if (own(header, 'alg') !== 'RS256') return INVALID
  if (own(header, 'crit') !== undefined) return INVALID
  const kid = own(header, 'kid')
  if (typeof kid !== 'string' || kid.length === 0 || kid.length > 256) return INVALID

  let key: CryptoKey | null
  try {
    key = await options.keys.key(certsUrl(options.teamDomain), kid)
  } catch (error) {
    if (error instanceof JwksUnavailable) return { ok: false, reason: 'unavailable' }
    return INVALID
  }
  if (!key) return INVALID

  const signed = new TextEncoder().encode(`${rawHeader}.${rawPayload}`)
  let valid = false
  try {
    valid = await crypto.subtle.verify(RS256, key, signature, signed)
  } catch {
    valid = false
  }
  if (!valid) return INVALID
  if (!checkClaims(payload, options)) return INVALID
  return { ok: true, payload }
}
