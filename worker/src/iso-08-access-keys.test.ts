// ISO-08: Worker-native hashed access keys (Basic/Bearer) and Cloudflare
// Access service tokens (COUNCIL_SERVICE_TOKEN_MAP). Confirms flag-off parity,
// fail-closed config validation, constant-time digest checks, strict expiry,
// read-only enforcement on uploads, and strict tenant isolation.
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { councilFromServiceToken, parseAccessKeyMap, parseServiceTokenMap } from './access-keys'
import { readConfig } from './config'
import {
  GOOD_CSV,
  SNAPSHOT_ID,
  b64url,
  expectSecurityHeaders,
  harness,
  makeEnv,
  req,
  signToken,
  standardClaims,
  tokenFor,
  uploadHarness,
  uploadRequest,
} from './test/helpers'

const ALLOWED = new Set(['council-a', 'council-b', 'council-c'])
const TEST_NOW_MS = Date.parse('2026-12-15T12:00:00Z')
const FUTURE_EXPIRY = '2026-12-29T12:00:00Z'
const PAST_EXPIRY = '2026-12-15T12:00:00Z'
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

function serviceJwt(commonName: unknown, extra: Record<string, unknown> = {}) {
  return signToken(
    standardClaims({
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

  it('validates flag gating in readConfig', async () => {
    // Flag off: ignores invalid or absent COUNCIL_ACCESS_KEYS.
    expect(readConfig(makeEnv())).not.toBeNull()
    expect(readConfig(makeEnv({ ACCESS_KEY_AUTH_ENABLED: 'false', COUNCIL_ACCESS_KEYS: 'bad' }))).not.toBeNull()
    // Flag on: missing or bad key map makes Worker answer 500.
    expect(readConfig(makeEnv({ ACCESS_KEY_AUTH_ENABLED: 'true' }))).toBeNull()
    expect(
      readConfig(makeEnv({ ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() })),
    ).not.toBeNull()
  })
})

describe('ISO-08 Worker access keys and service tokens', () => {
  it('flag off keeps 401 behavior unchanged even with valid Basic or Bearer headers', async () => {
    const keys = await makeAccessKeyConfig()
    const h = harness({ ACCESS_KEY_AUTH_ENABLED: 'false', COUNCIL_ACCESS_KEYS: keys }, { now: () => TEST_NOW_MS })
    const res = await h.call(
      req('/data/index.json', { headers: { Authorization: `Bearer tester-a.${SECRET_A}` } }),
    )
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toBeNull()
    expect(h.env.SNAPSHOTS.gets).toEqual([])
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

  it('supports Bearer API access and Basic browser login scoped strictly to key tenant', async () => {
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

    const basicHeader = `Basic ${btoa(`tester-a:${SECRET_A}`)}`
    const appRes = await h.call(req('/', { headers: { Authorization: basicHeader } }))
    expect(appRes.status).toBe(200)
    expect(await appRes.text()).toContain('<title>app</title>')
    expect(appRes.headers.get('vary')).toContain('Authorization')
  })

  it('rejects expired, unknown, wrong-secret, or short keys without leaking data', async () => {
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
      'Token something',
      `Bearer ${b64url('anything')}`,
    ]
    for (const header of invalidAuths) {
      const res = await h.call(req('/data/index.json', { headers: { Authorization: header } }))
      expect(res.status, header).toBe(401)
      expect(res.headers.get('www-authenticate')).toContain('Basic')
    }
    expect(h.env.SNAPSHOTS.gets).toEqual([])
    expect(PAST_EXPIRY).toBeTruthy()
  })

  it('does not fall back to Authorization when Cf-Access-Jwt-Assertion header is present', async () => {
    const h = harness(
      { ACCESS_KEY_AUTH_ENABLED: 'true', COUNCIL_ACCESS_KEYS: await makeAccessKeyConfig() },
      { now: () => TEST_NOW_MS },
    )
    for (const badJwt of ['', 'not.a.jwt']) {
      const res = await h.call(
        req('/data/index.json', {
          headers: {
            'Cf-Access-Jwt-Assertion': badJwt,
            Authorization: `Bearer tester-a.${SECRET_A}`,
          },
        }),
      )
      expect(res.status).toBe(401)
    }
    expect(h.env.SNAPSHOTS.gets).toEqual([])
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
    const personToken = await tokenFor('council-a', 'officer')
    const resPerson = await h.call(uploadRequest(personToken, GOOD_CSV))
    expect(resPerson.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
  })

  it('reads tenant snapshots via mapped Cloudflare Access Service Token', async () => {
    const h = harness({
      COUNCIL_SERVICE_TOKEN_MAP: 'api-reader-b.access=council-b:officer',
    })
    const res = await h.call(
      req(`/data/${SNAPSHOT_ID}/overview.json?council=council-a`, {
        token: await serviceJwt('api-reader-b.access'),
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('"council_id":"council-b"')
    expect(h.env.SNAPSHOTS.gets).toEqual([`snapshots/council-b/${SNAPSHOT_ID}/overview.json`])
  })
})
