// Test helpers for the Worker. Keys are made at run time with WebCrypto and
// are never written to disk. Nothing here calls the network.
import { SNAPSHOT_FILES } from '@council/contracts'
import { CANARY, COUNCIL_IDS } from '@council/fixtures/councils'
import { createWorker, type WorkerDeps } from '../index'
import type { Env, StoredObject } from '../types'

export const TEAM_DOMAIN = 'test-team.example-access.test'
export const ISSUER = `https://${TEAM_DOMAIN}`
export const AUD = 'aud0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab'
export const KID = 'test-kid-1'
export const ORIGIN = 'https://dashboard.example.test'
export const SNAPSHOT_ID = '2026-11-30-r1'
/** A snapshot that exists for council-b only. */
export const B_ONLY_SNAPSHOT_ID = '2026-11-23-r9'

const enc = new TextEncoder()

export function b64url(bytes: Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? enc.encode(bytes) : bytes
  let bin = ''
  for (const b of raw) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export interface TestKeys {
  privateKey: CryptoKey
  publicJwk: JsonWebKey
  otherPrivateKey: CryptoKey
}

let keysPromise: Promise<TestKeys> | null = null

export function testKeys(): Promise<TestKeys> {
  keysPromise ??= (async () => {
    const params = {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    }
    const pair = (await crypto.subtle.generateKey(params, true, ['sign', 'verify'])) as CryptoKeyPair
    const other = (await crypto.subtle.generateKey(params, true, ['sign', 'verify'])) as CryptoKeyPair
    const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
    return { privateKey: pair.privateKey, publicJwk, otherPrivateKey: other.privateKey }
  })()
  return keysPromise
}

export async function jwks(): Promise<{ keys: JsonWebKey[] }> {
  const { publicJwk } = await testKeys()
  return { keys: [{ ...publicJwk, kid: KID, alg: 'RS256', use: 'sig' } as JsonWebKey] }
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

export function standardClaims(extra: Record<string, unknown> = {}): Record<string, unknown> {
  const now = nowSeconds()
  return {
    iss: ISSUER,
    aud: [AUD],
    sub: 'test-user',
    iat: now - 10,
    nbf: now - 10,
    exp: now + 600,
    council_id: 'council-a',
    ...extra,
  }
}

export interface SignOptions {
  header?: Record<string, unknown>
  key?: CryptoKey
}

/** Signs an RS256 token with the test key (or another key). */
export async function signToken(claims: Record<string, unknown>, options: SignOptions = {}): Promise<string> {
  const { privateKey } = await testKeys()
  const header = { alg: 'RS256', kid: KID, typ: 'JWT', ...options.header }
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', options.key ?? privateKey, enc.encode(input))
  return `${input}.${b64url(new Uint8Array(sig))}`
}

export function tokenFor(council: unknown = 'council-a', role?: unknown, extra: Record<string, unknown> = {}) {
  const claims = standardClaims({ council_id: council, ...extra })
  if (role !== undefined) claims.council_role = role
  return signToken(claims)
}

// ---------------------------------------------------------------------------
// In-memory R2-style bucket
// ---------------------------------------------------------------------------

export interface PutRecord {
  key: string
  bytes: Uint8Array
  options: unknown
}

export class FakeBucket {
  readonly objects = new Map<string, Uint8Array>()
  readonly gets: string[] = []
  readonly puts: PutRecord[] = []

  seed(key: string, value: string | Uint8Array): void {
    this.objects.set(key, typeof value === 'string' ? enc.encode(value) : value)
  }

  async get(key: string): Promise<(StoredObject & { httpMetadata: unknown; text(): Promise<string> }) | null> {
    this.gets.push(key)
    const bytes = this.objects.get(key)
    if (!bytes) return null
    const copy = bytes.slice()
    return {
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(copy)
          controller.close()
        },
      }),
      size: copy.byteLength,
      httpMetadata: { contentType: 'text/html' },
      text: async () => new TextDecoder().decode(copy),
    }
  }

  readonly lists: string[] = []

  /** R2 `list` subset: keys under `prefix`, in key order, at most `limit`. */
  async list(options: { prefix?: string; limit?: number } = {}): Promise<{ objects: { key: string }[]; truncated: boolean }> {
    const prefix = options.prefix ?? ''
    this.lists.push(prefix)
    const keys = [...this.objects.keys()].filter((k) => k.startsWith(prefix)).sort()
    const limit = options.limit ?? 1000
    return { objects: keys.slice(0, limit).map((key) => ({ key })), truncated: keys.length > limit }
  }

  async put(key: string, value: ArrayBuffer | Uint8Array, options?: unknown): Promise<unknown> {
    const bytes = value instanceof Uint8Array ? value.slice() : new Uint8Array(value.slice(0))
    this.objects.set(key, bytes)
    this.puts.push({ key, bytes, options })
    return {}
  }
}

/** The seeded ward codes of a council: <letter>-w01, <letter>-w02, <letter>-w12. */
export function seededZones(council: string): string[] {
  const letter = council.slice(-1)
  return [`${letter}-w01`, `${letter}-w02`, `${letter}-w12`]
}

/** The content of one seeded file. council-b files carry the canary. */
export function seededContent(council: string, file: string): string {
  const letter = council.slice(-1)
  if (file === 'boundary.geojson') {
    // A small FeatureCollection with the ward codes (no real shapes).
    return JSON.stringify({
      type: 'FeatureCollection',
      council_id: council,
      features: seededZones(council).map((zone_code) => ({
        type: 'Feature',
        properties: { zone_code, name: `Ward ${zone_code}` },
        geometry: null,
      })),
      ...(council === 'council-b' ? { marker: CANARY } : {}),
    })
  }
  const doc: Record<string, unknown> = {
    council_id: council,
    file,
    zones: [`${letter}-w01`, `${letter}-w02`, `${letter}-w12`],
    figure: { state: 'value', value: council.length * 7 + file.length },
  }
  if (council === 'council-b') doc.marker = CANARY
  return JSON.stringify(doc)
}

export function seededSnapshots(): FakeBucket {
  const bucket = new FakeBucket()
  for (const council of COUNCIL_IDS) {
    bucket.seed(
      `snapshots/${council}/index.json`,
      JSON.stringify({
        council_id: council,
        snapshots: [{ snapshot_id: SNAPSHOT_ID, week_start: '2026-11-30', revision: 1, published_at: '2026-12-07T06:00:00Z' }],
        ...(council === 'council-b' ? { marker: CANARY } : {}),
      }),
    )
    for (const file of [...SNAPSHOT_FILES, 'boundary.geojson']) {
      bucket.seed(`snapshots/${council}/${SNAPSHOT_ID}/${file}`, seededContent(council, file))
    }
  }
  for (const file of SNAPSHOT_FILES) {
    bucket.seed(`snapshots/council-b/${B_ONLY_SNAPSHOT_ID}/${file}`, seededContent('council-b', file))
  }
  return bucket
}

export interface TestEnv extends Env {
  SNAPSHOTS: FakeBucket
  UPLOADS: FakeBucket
  ASSETS: { fetch: (request: Request) => Promise<Response>; calls: string[] }
}

export function makeAssets(): TestEnv['ASSETS'] {
  const calls: string[] = []
  return {
    calls,
    async fetch(request: Request) {
      calls.push(new URL(request.url).pathname)
      return new Response('<!doctype html><title>app</title>', {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=3600',
          'access-control-allow-origin': '*',
        },
      })
    },
  }
}

export function makeEnv(overrides: Partial<Record<keyof Env, unknown>> = {}): TestEnv {
  return {
    ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
    ACCESS_AUD: AUD,
    ALLOWED_COUNCILS: 'council-a,council-b,council-c',
    // The mode of the existing tests: council and role from the token claims.
    CLAIM_SOURCE: 'token_claims',
    SNAPSHOTS: seededSnapshots(),
    UPLOADS: new FakeBucket(),
    ASSETS: makeAssets(),
    ...overrides,
  } as TestEnv
}

export interface Harness {
  env: TestEnv
  jwksCalls: string[]
  call: (request: Request) => Promise<Response>
}

export function harness(envOverrides: Partial<Record<keyof Env, unknown>> = {}, deps: Partial<WorkerDeps> = {}): Harness {
  const env = makeEnv(envOverrides)
  const jwksCalls: string[] = []
  const worker = createWorker({
    fetchJwks: async (url) => {
      jwksCalls.push(url)
      return jwks()
    },
    ...deps,
  })
  const ctx = { waitUntil() {}, passThroughOnException() {} }
  return { env, jwksCalls, call: (request) => worker.fetch(request, env, ctx) }
}

/** A harness with the server upload flag on (UPLOADS_ENABLED = "true"). */
export function uploadHarness(envOverrides: Partial<Record<keyof Env, unknown>> = {}, deps: Partial<WorkerDeps> = {}): Harness {
  return harness({ UPLOADS_ENABLED: 'true', ...envOverrides }, deps)
}

// ---------------------------------------------------------------------------
// CLAIM_SOURCE = "email_map": the council comes from COUNCIL_MAP, looked up by
// the verified email (or service token common_name). Synthetic addresses only.
// ---------------------------------------------------------------------------

export const EMAIL_A_OFFICER = 'officer.one@example.com'
export const EMAIL_A_STAFF = 'staff.one@example.org'
export const EMAIL_B_OFFICER = 'officer.b@example.com'
export const EMAIL_UNMAPPED = 'nobody@example.com'
export const SERVICE_A = 'svc-a123.access'
export const SERVICE_B = 'svc-b456.access'

export const TEST_COUNCIL_MAP: Record<string, string>[] = [
  { email: EMAIL_A_OFFICER, council: 'council-a', role: 'officer' },
  { email: EMAIL_A_STAFF, council: 'council-a', role: 'staff' },
  { email: EMAIL_B_OFFICER, council: 'council-b', role: 'officer' },
  { service_token: SERVICE_A, council: 'council-a', role: 'officer' },
  { service_token: SERVICE_B, council: 'council-b', role: 'officer' },
]

/** A harness in email_map mode. `map` is the COUNCIL_MAP value (JSON text). */
export function emailMapHarness(
  map: unknown = JSON.stringify(TEST_COUNCIL_MAP),
  envOverrides: Partial<Record<keyof Env, unknown>> = {},
  deps: Partial<WorkerDeps> = {},
): Harness {
  return harness({ CLAIM_SOURCE: 'email_map', COUNCIL_MAP: map, ...envOverrides }, deps)
}

/**
 * A token of a person signed in by email (Access one-time PIN). By default it
 * also claims council-b at the top level and under `custom`: email_map mode
 * must ignore both.
 */
export function emailToken(email: unknown, extra: Record<string, unknown> = {}): Promise<string> {
  return signToken(
    standardClaims({
      email,
      council_id: 'council-b',
      council_role: 'staff',
      custom: { council_id: 'council-b', council_role: 'staff' },
      ...extra,
    }),
  )
}

/** A service token: empty sub, a common_name, no email. */
export function serviceToken(commonName: unknown, extra: Record<string, unknown> = {}): Promise<string> {
  const claims = standardClaims({ sub: '', common_name: commonName, council_id: 'council-b', ...extra })
  return signToken(claims)
}

export interface RequestOptions {
  method?: string
  token?: string | null
  headers?: Record<string, string>
  body?: BodyInit | null
}

export function req(path: string, options: RequestOptions = {}): Request {
  const headers = new Headers(options.headers)
  if (options.token) headers.set('Cf-Access-Jwt-Assertion', options.token)
  return new Request(`${ORIGIN}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body ?? null,
  })
}

/** A valid upload request for council-a, with fields that can be changed. */
export function uploadRequest(
  token: string,
  csv: string | Uint8Array,
  options: { dataset?: string; headers?: Record<string, string>; method?: string; path?: string } = {},
): Request {
  const bytes = (typeof csv === 'string' ? enc.encode(csv) : csv) as Uint8Array<ArrayBuffer>
  return req(options.path ?? `/upload/${options.dataset ?? 'bulky_waste_collections'}`, {
    method: options.method ?? 'POST',
    token,
    headers: {
      'content-type': 'text/csv',
      'content-length': String(bytes.byteLength),
      'sec-fetch-site': 'same-origin',
      origin: ORIGIN,
      ...options.headers,
    },
    body: bytes,
  })
}

export const BULKY_HEADER = 'period_start,period_end,zone_code,collections,items_collected'
export const GOOD_CSV = `${BULKY_HEADER}\r\n2026-11-30,2026-12-06,a-w01,12,30\r\n2026-11-30,2026-12-06,a-w02,8,19\r\n`

export const SECURITY_HEADER_EXPECTATIONS: Record<string, string> = {
  'cache-control': 'private, no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'content-security-policy-report-only': "require-trusted-types-for 'script'",
}

export function expectSecurityHeaders(response: Response): string[] {
  const problems: string[] = []
  for (const [name, value] of Object.entries(SECURITY_HEADER_EXPECTATIONS)) {
    if (response.headers.get(name) !== value) problems.push(`${name}=${response.headers.get(name)}`)
  }
  const vary = response.headers.get('vary') ?? ''
  if (!/cf-access-jwt-assertion/i.test(vary)) problems.push(`vary=${vary}`)
  const pp = response.headers.get('permissions-policy') ?? ''
  for (const feature of ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()']) {
    if (!pp.includes(feature)) problems.push(`permissions-policy missing ${feature}`)
  }
  for (const [name] of response.headers) {
    if (name.toLowerCase().startsWith('access-control-')) problems.push(`cors header ${name}`)
  }
  return problems
}
