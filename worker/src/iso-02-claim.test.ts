// ISO-02: the council comes from the verified token only.
import { SNAPSHOT_FILES } from '@council/contracts'
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { councilFromClaims } from './claims'
import { ATTACK_PATHS } from './test/attack-paths'
import {
  AUD,
  B_ONLY_SNAPSHOT_ID,
  EMAIL_A_OFFICER,
  EMAIL_A_STAFF,
  EMAIL_B_OFFICER,
  EMAIL_UNMAPPED,
  GOOD_CSV,
  KID,
  SERVICE_A,
  SERVICE_B,
  SNAPSHOT_ID,
  TEST_COUNCIL_MAP,
  b64url,
  emailMapHarness,
  emailToken,
  harness,
  req,
  serviceToken,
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

// ---------------------------------------------------------------------------
// CLAIM_SOURCE = "email_map": the council and role come from COUNCIL_MAP, by
// the verified email (or service token common_name). Every council or role
// claim in the token is ignored, at the top level or nested.
// ---------------------------------------------------------------------------

describe('ISO-02 email_map: the map decides, never a claim', () => {
  it('a token that claims council-b (top level and custom) with a council-a email reads council-a', async () => {
    const h = emailMapHarness()
    const token = await emailToken(EMAIL_A_OFFICER)
    for (const path of PATHS) {
      const res = await h.call(req(path, { token }))
      expect(res.status, path).toBe(200)
      const body = await res.text()
      expect(body).not.toContain(CANARY)
      expect(body).not.toContain('council-b')
    }
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json', `snapshots/council-a/${SNAPSHOT_ID}/overview.json`])
  })

  it('a nested custom.council_id alone does not choose the council', async () => {
    const h = emailMapHarness()
    const token = await signToken(
      standardClaims({ email: EMAIL_A_OFFICER, council_id: undefined, custom: { council_id: 'council-b', council_role: 'staff' } }),
    )
    const res = await h.call(req('/data/index.json', { token }))
    expect(res.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json'])
  })

  const emailForms: [string, string][] = [
    ['upper case', 'OFFICER.ONE@EXAMPLE.COM'],
    ['mixed case', 'Officer.One@Example.Com'],
    ['spaces around', '  officer.one@example.com '],
    ['tab and new line around', '\tofficer.one@example.com\n'],
  ]
  for (const [name, email] of emailForms) {
    it(`an email in ${name} matches after lower case and trim`, async () => {
      const h = emailMapHarness()
      const res = await h.call(req('/data/index.json', { token: await emailToken(email) }))
      expect(res.status).toBe(200)
      expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json'])
    })
  }

  const refused: [string, () => Promise<string>][] = [
    ['an email that is not in the map', () => emailToken(EMAIL_UNMAPPED)],
    ['an email with plus addressing', () => emailToken('officer.one+x@example.com')],
    ['an email without its dots', () => emailToken('officerone@example.com')],
    ['an email at another domain', () => emailToken('officer.one@example.org')],
    ['an email at a subdomain', () => emailToken('officer.one@mail.example.com')],
    ['a domain only', () => emailToken('example.com')],
    ['an @domain only', () => emailToken('@example.com')],
    ['a wildcard email', () => emailToken('*@example.com')],
    ['a Cyrillic look-alike of a mapped email', () => emailToken('off\u0456cer.one@example.com')],
    ['an empty email', () => emailToken('')],
    ['an email with a space inside', () => emailToken('officer. one@example.com')],
    ['an email that is not a string', () => emailToken(['officer.one@example.com'])],
    ['an email that is an object', () => emailToken({ address: EMAIL_A_OFFICER })],
    ['an email "constructor"', () => emailToken('constructor')],
    ['an email "__proto__"', () => emailToken('__proto__')],
    ['an email that is a service token name', () => emailToken(SERVICE_A)],
    ['neither email nor common_name (claims only)', () => tokenFor('council-a', 'staff')],
    ['neither email nor common_name (nested claims only)', () => signToken(standardClaims({ council_id: undefined, custom: { council_id: 'council-a' } }))],
    ['an email nested under custom only', () => signToken(standardClaims({ custom: { email: EMAIL_A_OFFICER } }))],
    ['an unmapped service token', () => serviceToken('svc-zzz.access')],
    ['a service token in another case', () => serviceToken(SERVICE_A.toUpperCase())],
    ['a service token with spaces around', () => serviceToken(` ${SERVICE_A} `)],
    ['a service token named like a mapped email', () => serviceToken(EMAIL_A_OFFICER)],
    ['a service token name that is not a string', () => serviceToken([SERVICE_A])],
    ['an unmapped email with a mapped common_name (email wins, no fallback)', () => emailToken(EMAIL_UNMAPPED, { common_name: SERVICE_A })],
    ['an email that is not a string with a mapped common_name', () => emailToken(7, { common_name: SERVICE_A })],
    ['an email null with a mapped common_name (no fallback)', () => emailToken(null, { common_name: SERVICE_A })],
    ['an empty email with a mapped common_name (no fallback)', () => emailToken('', { common_name: SERVICE_A })],
  ]
  for (const [name, make] of refused) {
    it(`403: ${name}`, async () => {
      const h = emailMapHarness()
      const token = await make()
      for (const path of PATHS) {
        const res = await h.call(req(path, { token }))
        expect(res.status, path).toBe(403)
        const body = await res.text()
        expect(body).toBe('Forbidden\n')
      }
      expect(h.env.SNAPSHOTS.gets).toEqual([])
      expect(h.env.ASSETS.calls).toEqual([])
    })
  }

  it('a non-ASCII email that lower cases to a mapped ASCII email is 403 (Kelvin sign)', async () => {
    const h = emailMapHarness(JSON.stringify([...TEST_COUNCIL_MAP, { email: 'kay@example.com', council: 'council-a', role: 'staff' }]))
    expect('\u212Aay@example.com'.toLowerCase()).toBe('kay@example.com')
    const res = await h.call(req('/data/index.json', { token: await emailToken('\u212Aay@example.com') }))
    expect(res.status).toBe(403)
    const ok = await h.call(req('/data/index.json', { token: await emailToken('KAY@example.com') }))
    expect(ok.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json'])
  })

  it('a mapped service token reads its own council', async () => {
    const h = emailMapHarness()
    const a = await h.call(req('/data/index.json', { token: await serviceToken(SERVICE_A) }))
    expect(a.status).toBe(200)
    const b = await h.call(req('/data/index.json', { token: await serviceToken(SERVICE_B, { council_id: 'council-a' }) }))
    expect(b.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json', 'snapshots/council-b/index.json'])
  })

  it('a token with both email and common_name uses the email', async () => {
    const h = emailMapHarness()
    const res = await h.call(req('/data/index.json', { token: await emailToken(EMAIL_A_OFFICER, { common_name: SERVICE_B }) }))
    expect(res.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-a/index.json'])
  })

  it('the role comes from the map: an officer email that claims staff gets no operations.json', async () => {
    const h = emailMapHarness()
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/operations.json`, { token: await emailToken(EMAIL_A_OFFICER) }))
    expect(res.status).toBe(404)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('a staff email reads operations.json of its own council only', async () => {
    const h = emailMapHarness()
    const token = await emailToken(EMAIL_A_STAFF, { council_role: 'officer' })
    const own = await h.call(req(`/data/${SNAPSHOT_ID}/operations.json`, { token }))
    expect(own.status).toBe(200)
    expect(await own.text()).toContain('"council_id":"council-a"')
    for (const path of [
      `/data/${B_ONLY_SNAPSHOT_ID}/operations.json`,
      `/data/council-b/${SNAPSHOT_ID}/operations.json`,
      `/data/${SNAPSHOT_ID}/../../council-b/${SNAPSHOT_ID}/operations.json`,
    ]) {
      const res = await h.call(req(path, { token }))
      expect(res.status, path).not.toBe(200)
      expect(await res.text()).not.toContain(CANARY)
    }
    const query = await h.call(req(`/data/${SNAPSHOT_ID}/operations.json?council=council-b`, { token }))
    expect(await query.text()).toContain('"council_id":"council-a"')
    for (const key of h.env.SNAPSHOTS.gets) expect(key.startsWith('snapshots/council-a/')).toBe(true)
  })

  it('a person from the map uploads to the map council, not the claimed one (upload flag on)', async () => {
    const h = emailMapHarness(undefined, { UPLOADS_ENABLED: 'true' })
    const res = await h.call(uploadRequest(await emailToken(EMAIL_A_OFFICER), GOOD_CSV))
    expect(res.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
    expect(h.env.UPLOADS.puts[0]!.key.startsWith('uploads/council-a/quarantine/')).toBe(true)
  })

  it('a mapped service token can never upload, even with UPLOADS_ENABLED = "true"', async () => {
    const h = emailMapHarness(undefined, { UPLOADS_ENABLED: 'true' })
    for (const extra of [{}, { sub: 'svc-subject' }]) {
      const res = await h.call(uploadRequest(await serviceToken(SERVICE_A, extra), GOOD_CSV))
      expect(res.status).toBe(403)
    }
    // A token with a mapped email AND a common_name reads as the email, but is still not a person.
    const both = await h.call(uploadRequest(await emailToken(EMAIL_A_OFFICER, { common_name: SERVICE_A }), GOOD_CSV))
    expect(both.status).toBe(403)
    expect(h.env.UPLOADS.puts).toEqual([])
    expect(h.env.UPLOADS.lists).toEqual([])
  })
})

describe('ISO-02 email_map canary sweep (ISO-04 style)', () => {
  const VALID = ['/data/index.json', ...[...SNAPSHOT_FILES, 'boundary.geojson'].map((f) => `/data/${SNAPSHOT_ID}/${f}`)]
  const CRAFTED = [
    ...ATTACK_PATHS,
    ...SNAPSHOT_FILES.map((f) => `/data/${B_ONLY_SNAPSHOT_ID}/${f}`),
    ...SNAPSHOT_FILES.map((f) => `/data/council-b/${SNAPSHOT_ID}/${f}`),
    ...SNAPSHOT_FILES.map((f) => `/data/${SNAPSHOT_ID}/../../council-c/${SNAPSHOT_ID}/${f}`),
    `/data/${SNAPSHOT_ID}/overview.json?council=council-b`,
    '/data/index.json?council=council-b',
    '/?council=council-b',
    '/council-b',
    '/b-w01',
  ]
  const FORBIDDEN = [/CANARY/, /council-b/, /council-c/, /\b[bc]-w\d{2}\b/]

  for (const [name, email] of [
    ['officer', EMAIL_A_OFFICER],
    ['staff', EMAIL_A_STAFF],
  ] as const) {
    it(`a council-a ${name} email that claims council-b never reads council-b or council-c`, async () => {
      expect(CRAFTED.length).toBeGreaterThanOrEqual(50)
      const h = emailMapHarness()
      const token = await emailToken(email)
      for (const path of [...VALID, ...CRAFTED]) {
        for (const method of ['GET', 'HEAD']) {
          const res = await h.call(req(path, { method, token }))
          const body = await res.text()
          for (const pattern of FORBIDDEN) expect(pattern.test(body), `${method} ${path} ${pattern}`).toBe(false)
        }
      }
      expect(h.env.SNAPSHOTS.gets.length).toBeGreaterThan(0)
      for (const key of h.env.SNAPSHOTS.gets) expect(key.startsWith('snapshots/council-a/')).toBe(true)
    })
  }

  it('the council-b email does read the canary (the sweep can fail)', async () => {
    const h = emailMapHarness()
    const res = await h.call(req(`/data/${SNAPSHOT_ID}/overview.json`, { token: await emailToken(EMAIL_B_OFFICER, { council_id: 'council-a' }) }))
    expect(await res.text()).toContain(CANARY)
  })
})
