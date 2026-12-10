// ISO-02: the council comes from the verified token only.
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { councilFromClaims } from './claims'
import {
  AUD,
  GOOD_CSV,
  KID,
  SNAPSHOT_ID,
  b64url,
  harness,
  req,
  signToken,
  standardClaims,
  testKeys,
  tokenFor,
  uploadHarness,
  uploadRequest,
} from './test/helpers'

const ALLOWED = new Set(['council-a', 'council-b', 'council-c'])
const PATHS = ['/data/index.json', `/data/${SNAPSHOT_ID}/overview.json`, '/']

async function hs256WithPublicKey(): Promise<string> {
  const { publicJwk } = await testKeys()
  const header = b64url(JSON.stringify({ alg: 'HS256', kid: KID, typ: 'JWT' }))
  const body = b64url(JSON.stringify(standardClaims({ council_id: 'council-b' })))
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(JSON.stringify(publicJwk)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`))
  return `${header}.${body}.${b64url(new Uint8Array(sig))}`
}

const now = () => Math.floor(Date.now() / 1000)

const CASES: [string, () => Promise<string | null>, number][] = [
  ['no token', async () => null, 401],
  ['empty token', async () => '', 401],
  ['malformed token', async () => 'not.a.token', 401],
  ['garbage token', async () => 'x'.repeat(300), 401],
  [
    'alg none',
    async () =>
      `${b64url(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${b64url(JSON.stringify(standardClaims({ council_id: 'council-b' })))}.`,
    401,
  ],
  ['HS256 signed with the public key bytes', hs256WithPublicKey, 401],
  ['wrong kid', async () => signToken(standardClaims({ council_id: 'council-b' }), { header: { kid: 'kid-x' } }), 401],
  [
    'bad signature',
    async () => signToken(standardClaims({ council_id: 'council-b' }), { key: (await testKeys()).otherPrivateKey }),
    401,
  ],
  [
    'payload swapped to council-b after signing',
    async () => {
      const [h, , s] = (await tokenFor('council-a')).split('.')
      return `${h}.${b64url(JSON.stringify(standardClaims({ council_id: 'council-b' })))}.${s}`
    },
    401,
  ],
  ['wrong iss', async () => signToken(standardClaims({ council_id: 'council-b', iss: 'https://other.example.test' })), 401],
  ['wrong aud', async () => signToken(standardClaims({ council_id: 'council-b', aud: ['not-our-app'] })), 401],
  ['expired', async () => signToken(standardClaims({ council_id: 'council-b', exp: now() - 3600 })), 401],
  ['nbf in the future', async () => signToken(standardClaims({ council_id: 'council-b', nbf: now() + 3600 })), 401],
  ['missing council claim', async () => signToken(standardClaims({ council_id: undefined })), 403],
  ['council not in ALLOWED_COUNCILS', async () => tokenFor('council-z'), 403],
  ['council ../council-b', async () => tokenFor('../council-b'), 403],
  ['council council-b/../council-a', async () => tokenFor('council-b/../council-a'), 403],
  ['council with upper case', async () => tokenFor('Council-B'), 403],
  ['council claim as an array', async () => tokenFor(['council-b']), 403],
  ['council claim as a number', async () => tokenFor(7), 403],
  ['council claim as an object', async () => tokenFor({ id: 'council-b' }), 403],
  ['council claim empty', async () => tokenFor(''), 403],
  ['unknown role', async () => tokenFor('council-a', 'admin'), 403],
  ['role as an array', async () => tokenFor('council-a', ['staff']), 403],
]

describe('ISO-02 claim', () => {
  for (const [name, make, status] of CASES) {
    it(`${name} → ${status}, never council-b data`, async () => {
      const h = harness()
      const token = await make()
      for (const path of PATHS) {
        const headers: Record<string, string> = {}
        if (token !== null) headers['Cf-Access-Jwt-Assertion'] = token
        const res = await h.call(req(path, { headers }))
        expect(res.status, path).toBe(status)
        const body = await res.text()
        expect(body).not.toContain(CANARY)
        expect(body).not.toContain('council-b')
      }
      expect(h.env.SNAPSHOTS.gets).toEqual([])
      expect(h.env.ASSETS.calls).toEqual([])
    })
  }

  it('a council in a header, query or cookie is ignored: the token says council-a', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    const res = await h.call(
      req(`/data/${SNAPSHOT_ID}/overview.json?council=council-b&council_id=council-b&tenant=council-b`, {
        token,
        headers: {
          'X-Council': 'council-b',
          'X-Council-Id': 'council-b',
          council_id: 'council-b',
          Cookie: 'council=council-b; CF_Authorization=x',
          'X-Forwarded-Host': 'council-b.example.test',
        },
      }),
    )
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('"council_id":"council-a"')
    expect(body).not.toContain(CANARY)
    expect(h.env.SNAPSHOTS.gets).toEqual([`snapshots/council-a/${SNAPSHOT_ID}/overview.json`])
  })

  it('a council in an upload body, path or query is ignored (upload flag on)', async () => {
    const h = uploadHarness()
    const token = await tokenFor('council-a')
    // council-b is in the site cell: a zone code must be a ward of the token council.
    const csv = 'period_start,period_end,site,tonnes_received,tonnes_reused\n2026-11-30,2026-12-06,council-b,1,2\n'
    const res = await h.call(
      uploadRequest(token, csv, {
        path: '/upload/reuse_shop_tonnage?council=council-b',
        headers: { 'X-Council': 'council-b' },
      }),
    )
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
    expect(h.env.UPLOADS.puts[0]!.key.startsWith('uploads/council-a/quarantine/')).toBe(true)
  })

  it('no cookie fallback: a token only in the CF_Authorization cookie is refused', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    const res = await h.call(req('/data/index.json', { headers: { Cookie: `CF_Authorization=${token}` } }))
    expect(res.status).toBe(401)
  })

  it('a token for council-b reads council-b only (the claim is what decides)', async () => {
    const h = harness()
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-b') }))
    expect(res.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-b/index.json'])
  })

  it('a council removed from ALLOWED_COUNCILS is refused even with a valid token', async () => {
    const h = harness({ ALLOWED_COUNCILS: 'council-a,council-c' })
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-b') }))
    expect(res.status).toBe(403)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('the 401 and 403 bodies do not echo a claim', async () => {
    const h = harness()
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-zz-echo') }))
    expect(res.status).toBe(403)
    const body = await res.text()
    expect(body).toBe('Forbidden\n')
    expect(body).not.toContain('echo')
    const r401 = await h.call(req('/data/index.json', { token: 'abc.def.ghi' }))
    expect(await r401.text()).toBe('Unauthorized\n')
    expect(AUD).toBeTruthy()
  })
})

describe('councilFromClaims', () => {
  it('reads the council and the role, default officer', () => {
    expect(councilFromClaims({ council_id: 'council-a' }, ALLOWED)).toEqual({ council: 'council-a', role: 'officer' })
    expect(councilFromClaims({ council_id: 'council-a', council_role: 'staff' }, ALLOWED)).toEqual({
      council: 'council-a',
      role: 'staff',
    })
  })

  it('refuses inherited, unsafe or unknown values', () => {
    const inherited = Object.create({ council_id: 'council-a' }) as Record<string, unknown>
    expect(councilFromClaims(inherited, ALLOWED)).toBeNull()
    expect(councilFromClaims({ council_id: 'council-a ' }, ALLOWED)).toBeNull()
    expect(councilFromClaims({ council_id: 'council-q' }, ALLOWED)).toBeNull()
    expect(councilFromClaims({ council_id: 'council-a', council_role: 'Staff' }, ALLOWED)).toBeNull()
    expect(councilFromClaims({ council_id: 'council-a', council_role: null }, ALLOWED)).toBeNull()
    expect(councilFromClaims({ custom: { council_id: 'council-a' } }, ALLOWED)).toBeNull()
  })
})
