// CLAIM_SOURCE and COUNCIL_MAP: the configuration of email_map mode.
//
// Any bad value makes the WHOLE configuration bad: every request is 500 and
// nothing is read (fail closed). There is no partial use of a map, and no
// fallback from one claim source to the other. Synthetic addresses only.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COUNCIL_MAP_MAX_ENTRIES, parseCouncilMap } from './council-map'
import {
  EMAIL_A_OFFICER,
  SERVICE_A,
  TEST_COUNCIL_MAP,
  emailMapHarness,
  emailToken,
  harness,
  req,
  serviceToken,
  signToken,
  standardClaims,
  tokenFor,
} from './test/helpers'

const ALLOWED = new Set(['council-a', 'council-b', 'council-c'])
const GOOD = JSON.stringify(TEST_COUNCIL_MAP)

const entry = (extra: Record<string, unknown> = {}) => ({ email: 'x.one@example.com', council: 'council-a', role: 'officer', ...extra })
const json = (list: unknown) => JSON.stringify(list)
/** The good test map with one more entry. */
const plus = (extra: unknown) => json([...TEST_COUNCIL_MAP, extra])
const manyEntries = (n: number) =>
  json(Array.from({ length: n }, (_, i) => ({ email: `user${i}@example.com`, council: 'council-a', role: 'officer' })))

/** Each value makes the whole map invalid. */
const INVALID_MAPS: [string, unknown][] = [
  ['not JSON', '{not json'],
  ['empty text', ''],
  ['JSON null', 'null'],
  ['a JSON object, not an array', json({ email: EMAIL_A_OFFICER, council: 'council-a', role: 'officer' })],
  ['a JSON string', json('officer.one@example.com')],
  ['an empty array', '[]'],
  ['a string entry', plus('officer.two@example.com')],
  ['a null entry', plus(null)],
  ['an array entry', plus(['officer.two@example.com', 'council-a', 'officer'])],
  ['an extra key', plus(entry({ name: 'Officer Two' }))],
  ['a __proto__ key', `[${GOOD.slice(1, -1)},{"email":"x.one@example.com","council":"council-a","role":"officer","__proto__":{"x":1}}]`],
  ['both email and service_token', plus(entry({ service_token: 'svc-x.access' }))],
  ['neither email nor service_token', plus({ council: 'council-a', role: 'officer' })],
  ['an upper case email', plus(entry({ email: 'Officer.Two@example.com' }))],
  ['an upper case domain', plus(entry({ email: 'officer.two@EXAMPLE.com' }))],
  ['a non-ASCII email', plus(entry({ email: 'off\u00efcer@example.com' }))],
  ['a non-ASCII (Kelvin sign) email', plus(entry({ email: 'o\u212Aay@example.com' }))],
  ['an email with spaces around it', plus(entry({ email: ' officer.two@example.com ' }))],
  ['an email with a space inside', plus(entry({ email: 'officer two@example.com' }))],
  ['a domain entry without a local part', plus(entry({ email: '@example.com' }))],
  ['a bare domain', plus(entry({ email: 'example.com' }))],
  ['a wildcard local part', plus(entry({ email: '*@example.com' }))],
  ['a wildcard domain', plus(entry({ email: 'officer@*.example.com' }))],
  ['two @ signs', plus(entry({ email: 'a@b@example.com' }))],
  ['no domain after @', plus(entry({ email: 'officer.two@' }))],
  ['a domain without a dot', plus(entry({ email: 'officer.two@localhost' }))],
  ['an empty email', plus(entry({ email: '' }))],
  ['an email that is not a string', plus(entry({ email: 42 }))],
  ['an empty service_token', plus({ service_token: '', council: 'council-a', role: 'officer' })],
  ['a service_token with a space', plus({ service_token: 'svc x.access', council: 'council-a', role: 'officer' })],
  ['a service_token with spaces around it', plus({ service_token: ' svc-x.access', council: 'council-a', role: 'officer' })],
  ['a non-ASCII service_token', plus({ service_token: 'svc-\u00e9.access', council: 'council-a', role: 'officer' })],
  ['a service_token that is not a string', plus({ service_token: 7, council: 'council-a', role: 'officer' })],
  ['an unsafe council id', plus(entry({ council: '../council-b' }))],
  ['an upper case council id', plus(entry({ council: 'Council-A' }))],
  ['an unknown council', plus(entry({ council: 'council-z' }))],
  ['a council that is not a string', plus(entry({ council: ['council-a'] }))],
  ['a missing council', plus({ email: 'x.one@example.com', role: 'officer' })],
  ['a missing role', plus({ email: 'x.one@example.com', council: 'council-a' })],
  ['an unknown role', plus(entry({ role: 'admin' }))],
  ['a role in upper case', plus(entry({ role: 'Staff' }))],
  ['a role that is not a string', plus(entry({ role: null }))],
  ['a duplicate email', plus(entry({ email: EMAIL_A_OFFICER, council: 'council-a' }))],
  ['a duplicate email with another council', plus(entry({ email: EMAIL_A_OFFICER, council: 'council-c' }))],
  ['a duplicate service token', plus({ service_token: SERVICE_A, council: 'council-c', role: 'staff' })],
  [`more than ${COUNCIL_MAP_MAX_ENTRIES} entries`, manyEntries(COUNCIL_MAP_MAX_ENTRIES + 1)],
  ['a map that is not text', TEST_COUNCIL_MAP],
  ['a missing map', undefined],
]

describe('parseCouncilMap', () => {
  it('reads a good map into two key spaces', () => {
    const map = parseCouncilMap(GOOD, ALLOWED)
    expect(map).not.toBeNull()
    expect(map!.emails.get(EMAIL_A_OFFICER)).toEqual({ council: 'council-a', role: 'officer' })
    expect(map!.emails.get('staff.one@example.org')).toEqual({ council: 'council-a', role: 'staff' })
    expect(map!.serviceTokens.get(SERVICE_A)).toEqual({ council: 'council-a', role: 'officer' })
    expect(map!.emails.has(SERVICE_A)).toBe(false)
    expect(map!.serviceTokens.has(EMAIL_A_OFFICER)).toBe(false)
  })

  it(`accepts exactly ${COUNCIL_MAP_MAX_ENTRIES} entries`, () => {
    expect(parseCouncilMap(manyEntries(COUNCIL_MAP_MAX_ENTRIES), ALLOWED)).not.toBeNull()
  })

  for (const [name, value] of INVALID_MAPS) {
    it(`refuses the whole map: ${name}`, () => {
      expect(parseCouncilMap(value, ALLOWED)).toBeNull()
    })
  }

  it('refuses a map with a council that is no longer in ALLOWED_COUNCILS', () => {
    expect(parseCouncilMap(GOOD, new Set(['council-a', 'council-c']))).toBeNull()
  })
})

/** Tokens that would be allowed with a good map. */
const ALLOWED_TOKENS: [string, () => Promise<string>][] = [
  ['a mapped email', () => emailToken(EMAIL_A_OFFICER)],
  ['a mapped service token', () => serviceToken(SERVICE_A)],
  ['a token with council claims only', () => tokenFor('council-a', 'staff')],
]

describe('email_map: a bad map denies every request (fail closed, no partial use)', () => {
  for (const [name, value] of INVALID_MAPS) {
    it(`500 for every token: ${name}`, async () => {
      const h = harness({ CLAIM_SOURCE: 'email_map', COUNCIL_MAP: value })
      for (const [tokenName, make] of ALLOWED_TOKENS) {
        const res = await h.call(req('/data/index.json', { token: await make() }))
        expect(res.status, tokenName).toBe(500)
        expect(await res.text()).toBe('Server error\n')
        const app = await h.call(req('/', { token: await make() }))
        expect(app.status, tokenName).toBe(500)
      }
      expect(h.env.SNAPSHOTS.gets).toEqual([])
      expect(h.env.ASSETS.calls).toEqual([])
      expect(h.jwksCalls).toEqual([])
    })
  }

  it('500 when a council of the map is not in ALLOWED_COUNCILS', async () => {
    const h = emailMapHarness(GOOD, { ALLOWED_COUNCILS: 'council-a,council-c' })
    const res = await h.call(req('/data/index.json', { token: await emailToken(EMAIL_A_OFFICER) }))
    expect(res.status).toBe(500)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('the 500 body does not echo the map or an email', async () => {
    const h = emailMapHarness(plus(entry({ email: 'Leak.Me@example.com' })))
    const res = await h.call(req('/data/index.json', { token: await emailToken(EMAIL_A_OFFICER) }))
    const body = await res.text()
    expect(body).toBe('Server error\n')
    expect(body).not.toMatch(/@|example|council/i)
  })
})

describe('CLAIM_SOURCE: exactly "token_claims" or "email_map"', () => {
  const bad: [string, unknown][] = [
    ['missing', undefined],
    ['empty', ''],
    ['upper case', 'EMAIL_MAP'],
    ['padded', 'email_map '],
    ['both', 'token_claims,email_map'],
    ['a placeholder', 'REPLACE_ME'],
    ['another word', 'email'],
    ['a boolean', true],
    ['a number', 1],
  ]
  for (const [name, value] of bad) {
    it(`500 (never allow) when it is ${name}`, async () => {
      const h = harness({ CLAIM_SOURCE: value, COUNCIL_MAP: GOOD })
      for (const [tokenName, make] of ALLOWED_TOKENS) {
        const res = await h.call(req('/data/index.json', { token: await make() }))
        expect(res.status, tokenName).toBe(500)
      }
      expect(h.env.SNAPSHOTS.gets).toEqual([])
      expect(h.env.ASSETS.calls).toEqual([])
    })
  }

  it('token_claims ignores COUNCIL_MAP: the token claim decides, not the email', async () => {
    const h = harness({ CLAIM_SOURCE: 'token_claims', COUNCIL_MAP: GOOD })
    const res = await h.call(req('/data/index.json', { token: await tokenFor('council-b', undefined, { email: EMAIL_A_OFFICER }) }))
    expect(res.status).toBe(200)
    expect(h.env.SNAPSHOTS.gets).toEqual(['snapshots/council-b/index.json'])
  })

  it('token_claims does not fall back to the map when the council claim is missing', async () => {
    const h = harness({ CLAIM_SOURCE: 'token_claims', COUNCIL_MAP: GOOD })
    const claims = standardClaims({ email: EMAIL_A_OFFICER })
    delete claims.council_id
    const res = await h.call(req('/data/index.json', { token: await signToken(claims) }))
    expect(res.status).toBe(403)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('token_claims works with no COUNCIL_MAP and with a bad one (it is not read)', async () => {
    for (const map of [undefined, '{not json']) {
      const h = harness({ CLAIM_SOURCE: 'token_claims', COUNCIL_MAP: map })
      const res = await h.call(req('/data/index.json', { token: await tokenFor('council-a') }))
      expect(res.status).toBe(200)
    }
  })
})

describe('wrangler.toml and the example map', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')

  it('staging uses email_map', () => {
    expect(toml).toMatch(/^CLAIM_SOURCE = "email_map"$/m)
  })

  it('COUNCIL_MAP is not in wrangler.toml (a secret set by the owner)', () => {
    expect(toml).not.toMatch(/^\s*COUNCIL_MAP\s*=/m)
    expect(toml).not.toMatch(/@/)
  })

  it('the example map is valid for the councils of wrangler.toml and uses example domains only', () => {
    const text = readFileSync(new URL('../COUNCIL_MAP.example.json', import.meta.url), 'utf8')
    const councils = /^ALLOWED_COUNCILS = "([^"]+)"$/m.exec(toml)![1]!.split(',')
    const map = parseCouncilMap(text, new Set(councils))
    expect(map).not.toBeNull()
    for (const email of map!.emails.keys()) expect(email).toMatch(/@example\.(com|org)$/)
    const tenants = [...map!.emails.values()]
    for (const council of ['council-a', 'council-b', 'council-c']) {
      expect(tenants).toContainEqual({ council, role: 'officer' })
      expect(tenants).toContainEqual({ council, role: 'staff' })
    }
    const serviceCouncils = [...map!.serviceTokens.values()].map((t) => t.council).sort()
    expect(serviceCouncils).toEqual(['council-a', 'council-b'])
    // Every address in the file is an example address.
    for (const m of text.matchAll(/[^\s"]+@[^\s"]+/g)) expect(m[0]).toMatch(/@example\.(com|org)$/)
  })
})
