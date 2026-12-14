// ISO-08: Worker-native hashed access keys (Basic/Bearer) and Cloudflare
// Access service tokens (COUNCIL_SERVICE_TOKEN_MAP). Confirms flag-off parity,
// fail-closed config validation, constant-time digest checks, strict expiry,
// read-only enforcement on uploads, and strict tenant isolation.
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { councilFromServiceToken, parseAccessKeyMap, parseServiceTokenMap, verifyAccessKeyAuthorization } from './access-keys'
import { readConfig } from './config'
import {
  B_ONLY_SNAPSHOT_ID,
  GOOD_CSV,
  SNAPSHOT_ID,
  b64url,
  expectSecurityHeaders,
  harness,
  makeEnv,
  req,
  signToken,
  standardClaims,
  uploadHarness,
  uploadRequest,
} from './test/helpers'

const ALLOWED = new Set(['council-a', 'council-b', 'council-c'])
const TEST_NOW_MS = Date.parse('2026-12-15T12:00:00Z')
const TEST_NOW_SEC = Math.floor(TEST_NOW_MS / 1000)
const FUTURE_EXPIRY = '2026-12-29T12:00:00Z'
const SECRET_A = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6'
const SECRET_B = 'Z9y8X7w6V5u4T3s2R1q0P9o8N7m6L5k4'

async function sha256Hex(value: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function makeAccessKeyConfig(nowMs = TEST_NOW_MS): Promise<string> {
  const hashA = await sha256Hex(SECRET_A)
  const hashB = await sha256Hex(SECRET_B)
  return [
    `tester-a:${hashA}=council-a:officer@${FUTURE_EXPIRY}`,
    `staff-b:${hashB}=council-b:staff@${FUTURE_EXPIRY}`,
    `expired-a:${hashA}=council-a:officer@${new Date(nowMs).toISOString().slice(0, 19)}Z`,
  ].join(';')
}

function fixedClaims(extra: Record<string, unknown> = {}) {
  return standardClaims({
    iat: TEST_NOW_SEC - 10,
    nbf: TEST_NOW_SEC - 10,
    exp: TEST_NOW_SEC + 600,
    ...extra,
  })
}

function tokenAt(council: unknown = 'council-a', role?: unknown, extra: Record<string, unknown> = {}) {
  const claims = fixedClaims({ council_id: council, ...extra })
  if (role !== undefined) claims.council_role = role
  return signToken(claims)
}

function serviceJwt(commonName: unknown, extra: Record<string, unknown> = {}) {
  return signToken(
    fixedClaims({
      council_id: undefined,
      sub: '',
      common_name: commonName,
      ...extra,
    }),
  )
}

describe('parseServiceTokenMap & councilFromServiceToken', () => {
  it('parses valid client_id mappings and defaults role to officer', () => {
    const map = parseServiceTokenMap(
      'svc-alpha.access=council-a;\nsvc-beta:prod=council-b:staff',
      ALLOWED,
    )
    expect(map).not.toBeNull()
    expect(map!.get('svc-alpha.access')).toEqual({ council: 'council-a', role: 'officer' })
    expect(map!.get('svc-beta:prod')).toEqual({ council: 'council-b', role: 'staff' })
  })

  it.each([
    ['missing equals', 'svc-alpha'],
    ['short id', 'abc=council-a'],
    ['disallowed council', 'svc-alpha=council-z'],
    ['unsafe council', 'svc-alpha=../council-a'],
    ['unknown role', 'svc-alpha=council-a:admin'],
    ['extra colon', 'svc-alpha=council-a:staff:extra'],
    ['duplicate client_id', 'svc-alpha=council-a;svc-alpha=council-b'],
    ['Unicode NBSP in id', 'svc\u00a0alpha=council-a'],
    ['non-string', 42],
  ])('fails closed on invalid map (%s)', (_name, raw) => {
    expect(parseServiceTokenMap(raw, ALLOWED)).toBeNull()
  })

  it('requires empty sub, no email, no council_id/role, and exact common_name', () => {
    const map = parseServiceTokenMap('svc-client-01=council-a:officer', ALLOWED)!
    expect(councilFromServiceToken({ sub: '', common_name: 'svc-client-01' }, ALLOWED, map)).toEqual({
      council: 'council-a',
      role: 'officer',
    })
    expect(councilFromServiceToken({ sub: 'user-1', common_name: 'svc-client-01' }, ALLOWED, map)).toBeNull()
    expect(
      councilFromServiceToken(
        { sub: '', common_name: 'svc-client-01', email: 'u@example.test' },
        ALLOWED,
        map,
      ),
    ).toBeNull()
    expect(
      councilFromServiceToken(
        { sub: '', common_name: 'svc-client-01', council_id: 'council-b' },
        ALLOWED,
        map,
      ),
    ).toBeNull()
    expect(councilFromServiceToken({ sub: '', common_name: 'SVC-CLIENT-01' }, ALLOWED, map)).toBeNull()
  })
})

describe('parseAccessKeyMap', () => {
  it('fails closed when enabled config is missing, empty, or malformed', async () => {
    const validHash = await sha256Hex(SECRET_A)
    for (const bad of [
      undefined,
      null,
      '',
      '   ',
      'bad-entry',
      `demo-a:${validHash.slice(0, 63)}=council-a@${FUTURE_EXPIRY}`,
      `demo.dot:${validHash}=council-a@${FUTURE_EXPIRY}`,
      `demo-a:${validHash}=council-a`,
      `demo-a:${validHash}=council-z@${FUTURE_EXPIRY}`,
      `demo-a:${validHash}=council-a:admin@${FUTURE_EXPIRY}`,
      `demo-a:${validHash}=council-a@2026-02-30T00:00:00Z`,
      `demo-a:${validHash}=council-a@${FUTURE_EXPIRY};demo-a:${validHash}=council-b@${FUTURE_EXPIRY}`,
      `\u00a0demo-a:${validHash}=council-a@${FUTURE_EXPIRY}`,
    ]) {
      expect(parseAccessKeyMap(bad, ALLOWED)).toBeNull()
    }
  })

  it('validates strict "true" flag gating in readConfig', async () => {
    for (const offValue of [undefined, 'false', 'TRUE', ' true ', '1', true]) {
      const cfg = readConfig(makeEnv({ ACCESS_KEY_AUTH_ENABLED: offValue, COUNCIL_ACCESS_KEYS: 'bad' }))
      expect(cfg, String(offValue)).not.toBeNull()
      expect(cfg!.accessKeyAuthEnabled, String(offValue)).toBe(false)
      expect(cfg!.accessKeyMap, String(offValue)).toBeNull()
    }
    // Flag on: missing or bad key map makes Worker answer 500.
    expect(readConfig(makeEnv({ ACCESS_KEY_AUTH_ENABLED: 'true' }))).toBeNull()
    const onCfg = readConfig(
      makeEnv({ ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() }),
    )
    expect(onCfg).not.toBeNull()
    expect(onCfg!.accessKeyAuthEnabled).toBe(true)
  })
})

describe('ISO-08 Worker access keys and service tokens', () => {
  it('flag off keeps 401 behavior unchanged even with valid Basic or Bearer headers', async () => {
    const keys = await makeAccessKeyConfig()
    for (const offValue of ['false', 'TRUE', ' true ', '1']) {
      const h = harness(
        { ACCESS_KEY_AUTH_ENABLED: offValue, COUNCIL_ACCESS_KEYS: keys },
        { now: () => TEST_NOW_MS },
      )
      const res = await h.call(
        req('/data/index.json', { headers: { Authorization: `Bearer tester-a.${SECRET_A}` } }),
      )
      expect(res.status, offValue).toBe(401)
      expect(res.headers.get('www-authenticate')).toBeNull()
      expect(h.env.SNAPSHOTS.gets).toEqual([])
    }
  })

  it('flag on challenges unauthenticated requests with Basic WWW-Authenticate and Vary: Authorization', async () => {
    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() },
      { now: () => TEST_NOW_MS },
    )
    const res = await h.call(req('/'))
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toBe('Basic realm="TruCycle Council Dashboard", charset="UTF-8"')
    expect(res.headers.get('vary')).toContain('Authorization')
    expect(expectSecurityHeaders(res)).toEqual([])
    expect(h.env.ASSETS.calls).toEqual([])
  })

  it('supports Bearer API access and Basic browser login scoped strictly to key tenant and role', async () => {
    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() },
      { now: () => TEST_NOW_MS },
    )
    const apiRes = await h.call(
      req(`/data/${SNAPSHOT_ID}/overview.json?council=council-b`, {
        headers: { Authorization: `Bearer tester-a.${SECRET_A}`, 'X-Council': 'council-b' },
      }),
    )
    expect(apiRes.status).toBe(200)
    const apiBody = await apiRes.text()
    expect(apiBody).toContain('"council_id":"council-a"')
    expect(apiBody).not.toContain(CANARY)
    expect(apiRes.headers.get('vary')).toContain('Authorization')
    expect(expectSecurityHeaders(apiRes)).toEqual([])

    // Role and cross-snapshot isolation: officer cannot read operations.json or council-b snapshots.
    const officerOps = await h.call(
      req(`/data/${SNAPSHOT_ID}/operations.json`, {
        headers: { Authorization: `Bearer tester-a.${SECRET_A}` },
      }),
    )
    expect(officerOps.status).toBe(404)

    const crossSnapshot = await h.call(
      req(`/data/${B_ONLY_SNAPSHOT_ID}/overview.json`, {
        headers: { Authorization: `Bearer tester-a.${SECRET_A}` },
      }),
    )
    expect(crossSnapshot.status).toBe(404)
    expect(await crossSnapshot.text()).not.toContain(CANARY)

    // Staff key can read operations.json for its own council only.
    const staffOps = await h.call(
      req(`/data/${SNAPSHOT_ID}/operations.json`, {
        headers: { Authorization: `Bearer staff-b.${SECRET_B}` },
      }),
    )
    expect(staffOps.status).toBe(200)
    expect(await staffOps.text()).toContain('"council_id":"council-b"')

    const basicHeader = `Basic ${btoa(`tester-a:${SECRET_A}`)}`
    const appRes = await h.call(req('/', { headers: { Authorization: basicHeader } }))
    expect(appRes.status).toBe(200)
    expect(await appRes.text()).toContain('<title>app</title>')
    expect(appRes.headers.get('vary')).toContain('Authorization')
  })

  it('rejects expired, unknown, wrong-secret, non-UTF8, or Unicode-whitespace Authorization headers', async () => {
    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() },
      { now: () => TEST_NOW_MS },
    )
    const invalidAuths = [
      `Bearer tester-a.${SECRET_B}`,
      `Bearer unknown-id.${SECRET_A}`,
      `Bearer expired-a.${SECRET_A}`,
      'Bearer tester-a.too-short',
      `Basic ${btoa('tester-a:wrong')}`,
      'Basic !!!not-base64!!!',
      'Basic //8=',
      'Basic ====',
      `Bearer\u00a0tester-a.${SECRET_A}`,
      `Bearer \u00a0tester-a.${SECRET_A}`,
      'Token something',
      `Bearer ${b64url('anything')}`,
    ]
    for (const header of invalidAuths) {
      const res = await h.call(req('/data/index.json', { headers: { Authorization: header } }))
      expect(res.status, header).toBe(401)
      expect(res.headers.get('www-authenticate')).toContain('Basic')
    }
    const keyMap = parseAccessKeyMap(await makeAccessKeyConfig(), ALLOWED)!
    for (const nonByteHeader of [
      `Bearer \ufefftester-a.${SECRET_A}`,
      `Bearer\u2028tester-a.${SECRET_A}`,
      `Bearer\u3000tester-a.${SECRET_A}`,
    ]) {
      expect(
        await verifyAccessKeyAuthorization(nonByteHeader, keyMap, ALLOWED, TEST_NOW_MS),
        nonByteHeader,
      ).toBeNull()
    }
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('does not fall back to Authorization when Cf-Access-Jwt-Assertion header fails (401, 403, or 503)', async () => {
    const validKeys = await makeAccessKeyConfig()
    const authHeaders = (jwt: string) => ({
      'Cf-Access-Jwt-Assertion': jwt,
      Authorization: `Bearer tester-a.${SECRET_A}`,
    })

    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: validKeys },
      { now: () => TEST_NOW_MS },
    )
    for (const badJwt of ['', 'not.a.jwt']) {
      const res = await h.call(req('/data/index.json', { headers: authHeaders(badJwt) }))
      expect(res.status).toBe(401)
    }

    const forbiddenJwt = await tokenAt('council-z')
    const res403 = await h.call(req('/data/index.json', { headers: authHeaders(forbiddenJwt) }))
    expect(res403.status).toBe(403)

    const hDown = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: validKeys },
      {
        now: () => TEST_NOW_MS,
        fetchJwks: async () => {
          throw new Error('jwks unavailable')
        },
      },
    )
    const validJwt = await tokenAt('council-a')
    const res503 = await hDown.call(req('/data/index.json', { headers: authHeaders(validJwt) }))
    expect(res503.status).toBe(503)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
    expect(hDown.env.SNAPSHOTS.gets).toEqual([])
  })

  it('keeps upload-flag-off parity and uniform Vary: Authorization on 405', async () => {
    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig(), UPLOADS_ENABLED: 'false' },
      { now: () => TEST_NOW_MS },
    )
    const postRes = await h.call(
      req('/upload/bulky_waste_collections', {
        method: 'POST',
        headers: { Authorization: `Bearer tester-a.${SECRET_A}` },
        body: GOOD_CSV,
      }),
    )
    expect(postRes.status).toBe(405)
    expect(postRes.headers.get('allow')).toBe('GET, HEAD')
    expect(postRes.headers.get('vary')).toContain('Authorization')

    const getRes = await h.call(
      req('/upload/bulky_waste_collections', {
        method: 'GET',
        headers: { Authorization: `Bearer tester-a.${SECRET_A}` },
      }),
    )
    expect(getRes.status).toBe(200)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  it('denies POST /upload/* (403, zero puts) for both access keys and service tokens even when UPLOADS_ENABLED is true', async () => {
    const h = uploadHarness(
      {
        ACCESS_KEY_AUTH_ENABLED: 'true',
        COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig(),
        COUNCIL_SERVICE_TOKEN_MAP: 'ci-svc-01.access=council-a:officer',
      },
      { now: () => TEST_NOW_MS },
    )

    const keyUpload = uploadRequest('', GOOD_CSV, {
      headers: { Authorization: `Bearer tester-a.${SECRET_A}` },
    })
    const keyUploadReq = new Request(keyUpload.url, {
      method: keyUpload.method,
      headers: (() => {
        const hdrs = new Headers(keyUpload.headers)
        hdrs.delete('Cf-Access-Jwt-Assertion')
        return hdrs
      })(),
      body: GOOD_CSV,
    })
    const resKey = await h.call(keyUploadReq)
    expect(resKey.status).toBe(403)

    const svcToken = await serviceJwt('ci-svc-01.access')
    const resSvc = await h.call(uploadRequest(svcToken, GOOD_CSV))
    expect(resSvc.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])

    // Person JWT still works when UPLOADS_ENABLED is true.
    const personToken = await tokenAt('council-a', 'officer')
    const resPerson = await h.call(uploadRequest(personToken, GOOD_CSV))
    expect(resPerson.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
  })

  it('reads tenant snapshots via mapped Cloudflare Access Service Token and fails closed on bad map', async () => {
    const h = harness(
      { COUNCIL_SERVICE_TOKEN_MAP: 'api-reader-b.access=council-b:officer' },
      { now: () => TEST_NOW_MS },
    )
    const token = await serviceJwt('api-reader-b.access')
    const res = await h.call(
      req(`/data/${SNAPSHOT_ID}/overview.json?council=council-a`, { token }),
    )
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('"council_id":"council-b"')
    expect(h.env.SNAPSHOTS.gets).toEqual([`snapshots/council-b/${SNAPSHOT_ID}/overview.json`])

    // Officer role on service token denies operations.json
    const svcOps = await h.call(req(`/data/${SNAPSHOT_ID}/operations.json`, { token }))
    expect(svcOps.status).toBe(404)

    // Invalid service token map answers 500
    const badH = harness(
      { COUNCIL_SERVICE_TOKEN_MAP: 'bad=council-z' },
      { now: () => TEST_NOW_MS },
    )
    const badRes = await badH.call(req('/data/index.json', { token }))
    expect(badRes.status).toBe(500)
    expect(badH.env.SNAPSHOTS.gets).toEqual([])
  })
})
