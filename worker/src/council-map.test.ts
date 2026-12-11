// CLAIM_SOURCE and COUNCIL_MAP: the configuration of email_map mode.
//
// Any bad value makes the WHOLE configuration bad: every request is 500 and
// nothing is read (fail closed). There is no partial use of a map, and no
// fallback from one claim source to the other. Synthetic addresses only.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COUNCIL_MAP_MAX_ENTRIES, hasDuplicateKey, parseCouncilMap, tenantFromCouncilMap } from './council-map'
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
/** The good test map with one more entry, written as raw JSON text. */
const plusRaw = (entryText: string) => `[${GOOD.slice(1, -1)},${entryText}]`
/** A key of exactly `n` characters: an email or a service token name. */
const emailOfLength = (n: number) => `${'a'.repeat(n - '@example.com'.length)}@example.com`
const serviceOfLength = (n: number) => `${'s'.repeat(n - '.access'.length)}.access`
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
  // SF-1: a repeated key in one object. JSON.parse keeps the last value, so the
  // map is refused before JSON.parse can hide the first one.
  ['a repeated council key', plusRaw('{"email":"x.one@example.com","council":"council-a","council":"council-b","role":"officer"}')],
  ['a repeated email key', plusRaw('{"email":"x.one@example.com","email":"x.two@example.com","council":"council-a","role":"officer"}')],
  ['a repeated email key with the same value', plusRaw('{"email":"x.one@example.com","email":"x.one@example.com","council":"council-a","role":"officer"}')],
  ['a repeated role key', plusRaw('{"email":"x.one@example.com","council":"council-a","role":"staff","role":"officer"}')],
  ['a repeated service_token key', plusRaw('{"service_token":"svc-x.access","service_token":"svc-y.access","council":"council-a","role":"officer"}')],
  ['a repeated council key via a \\u escape', plusRaw('{"email":"x.one@example.com","council":"council-a","\\u0063ouncil":"council-b","role":"officer"}')],
  ['a repeated council key, both escaped', plusRaw('{"email":"x.one@example.com","cou\\u006Ecil":"council-a","\\u0063\\u006f\\u0075ncil":"council-b","role":"officer"}')],
  ['a repeated role key via a \\u escape inside the key', plusRaw('{"email":"x.one@example.com","council":"council-a","role":"staff","r\\u006fle":"officer"}')],
  ['a repeated key with whitespace around it', plusRaw('{ "email" : "x.one@example.com" ,\n "council" : "council-a" ,\t"council"\r: "council-b" , "role" : "officer" }')],
  ['a repeated key in a nested object', plusRaw('{"email":"x.one@example.com","council":{"id":"council-a","id":"council-b"},"role":"officer"}')],
  ['a repeated __proto__ key', plusRaw('{"email":"x.one@example.com","council":"council-a","role":"officer","__proto__":1,"__proto__":2}')],
  // m-4: the 254-character key cap.
  ['an email of 255 characters', plus(entry({ email: emailOfLength(255) }))],
  ['a service_token of 255 characters', plus({ service_token: serviceOfLength(255), council: 'council-a', role: 'officer' })],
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

  it('accepts an email and a service_token of exactly 254 characters', () => {
    const email = emailOfLength(254)
    const service = serviceOfLength(254)
    expect(email).toHaveLength(254)
    expect(service).toHaveLength(254)
    expect(emailOfLength(255)).toHaveLength(255)
    expect(serviceOfLength(255)).toHaveLength(255)
    const map = parseCouncilMap(plus(entry({ email })), ALLOWED)
    expect(map!.emails.get(email)).toEqual({ council: 'council-a', role: 'officer' })
    const map2 = parseCouncilMap(plus({ service_token: service, council: 'council-b', role: 'staff' }), ALLOWED)
    expect(map2!.serviceTokens.get(service)).toEqual({ council: 'council-b', role: 'staff' })
  })

  it('accepts the same key in different entries and escaped values (no repeated key in one object)', () => {
    const text = plusRaw('{ "email" : "x.one@example.com", "council" : "council-\\u0062", "role" : "st\\u0061ff" }')
    const map = parseCouncilMap(text, ALLOWED)
    expect(map!.emails.get('x.one@example.com')).toEqual({ council: 'council-b', role: 'staff' })
  })

  it('accepts a map text of exactly 256 KiB and refuses one character more (review 8 m-4, E20)', () => {
    const limit = 256 * 1024
    const padded = (n: number) => GOOD + ' '.repeat(n - GOOD.length)
    expect(padded(limit)).toHaveLength(limit)
    expect(parseCouncilMap(padded(limit), ALLOWED)).not.toBeNull()
    expect(parseCouncilMap(padded(limit + 1), ALLOWED)).toBeNull()
  })

  it('refuses a map with a council that is no longer in ALLOWED_COUNCILS', () => {
    expect(parseCouncilMap(GOOD, new Set(['council-a', 'council-c']))).toBeNull()
  })
})

describe('hasDuplicateKey (SF-1)', () => {
  const repeated: [string, string][] = [
    ['a repeated key', '{"a":1,"a":2}'],
    ['a repeated key after other keys', '{"a":1,"b":2,"c":3,"b":4}'],
    ['a repeated key via a \\u escape', '{"council":1,"\\u0063ouncil":2}'],
    ['a repeated key via an upper case \\u escape', '{"\\u004B":1,"K":2}'],
    ['a repeated key via a \\/ escape', '{"a/b":1,"a\\/b":2}'],
    ['a repeated key that holds an escaped quote', '{"a\\"b":1,"a\\u0022b":2}'],
    ['a repeated key that holds a backslash', '{"a\\\\":1,"a\\u005c":2}'],
    ['a repeated empty key', '{"":1,"":2}'],
    ['a repeated key in a nested object', '{"a":{"x":1,"x":2}}'],
    ['a repeated key deep in arrays', '[[{"a":[{"k":1,"k":2}]}]]'],
    ['a repeated key after a nested object closes', '{"a":{"b":1},"c":[{"d":2}],"a":3}'],
    ['a repeated key in the second entry', '[{"a":1},{"a":1,"a":1}]'],
    ['a repeated key with whitespace', '{ "a" :1 ,\n\t"a"\r: 2 }'],
  ]
  for (const [name, text] of repeated) {
    it(`finds ${name}`, () => {
      expect(() => JSON.parse(text)).not.toThrow()
      expect(hasDuplicateKey(text)).toBe(true)
    })
  }

  const distinct: [string, string][] = [
    ['an empty object', '{}'],
    ['the same key in two objects', '[{"a":1},{"a":2}]'],
    ['the same key at two levels', '{"a":{"a":{"a":1}}}'],
    ['a key and a value with the same text', '{"a":"a","b":"a"}'],
    ['keys that differ only by case', '{"a":1,"A":2}'],
    ['a key that ends in an escaped backslash', '{"a\\\\":1,"a":2}'],
    ['a key that holds an escaped quote and one that does not', '{"a\\"":1,"a":2}'],
    ['a string value that looks like a repeated key', '{"a":"{\\"a\\":1,\\"a\\":2}"}'],
    ['a string value with braces and colons', '{"a":"}:{,","b":"]["}'],
    ['keys after a nested object closes', '{"a":{"b":1},"b":2}'],
    ['the good test map', GOOD],
  ]
  for (const [name, text] of distinct) {
    it(`does not flag ${name}`, () => {
      expect(() => JSON.parse(text)).not.toThrow()
      expect(hasDuplicateKey(text)).toBe(false)
    })
  }

  it('does not flag the example map', () => {
    const text = readFileSync(new URL('../COUNCIL_MAP.example.json', import.meta.url), 'utf8')
    expect(hasDuplicateKey(text)).toBe(false)
  })
})

describe('tenantFromCouncilMap reads own claims only (m-4)', () => {
  const map = parseCouncilMap(GOOD, ALLOWED)!

  it('an email on the prototype of the payload is not read', () => {
    const payload = Object.create({ email: EMAIL_A_OFFICER }) as Record<string, unknown>
    expect('email' in payload).toBe(true)
    expect(tenantFromCouncilMap(payload, map)).toBeNull()
  })

  it('an email on the prototype does not hide an own service token common_name', () => {
    const payload = Object.assign(Object.create({ email: 'nobody@example.com' }) as Record<string, unknown>, { common_name: SERVICE_A })
    expect(tenantFromCouncilMap(payload, map)).toEqual({ council: 'council-a', role: 'officer' })
  })

  it('a common_name on the prototype of the payload is not read', () => {
    const payload = Object.create({ common_name: SERVICE_A }) as Record<string, unknown>
    expect(tenantFromCouncilMap(payload, map)).toBeNull()
  })

  it('an own email is read', () => {
    expect(tenantFromCouncilMap({ email: EMAIL_A_OFFICER }, map)).toEqual({ council: 'council-a', role: 'officer' })
  })
})

describe('tenantFromCouncilMap trims ASCII white space only (review 8 m-1)', () => {
  const map = parseCouncilMap(GOOD, ALLOWED)!
  const unicodeSpaces: [string, string][] = [
    ['U+00A0 no-break space', '\u00a0'],
    ['U+FEFF byte order mark', '\ufeff'],
    ['U+2028 line separator', '\u2028'],
    ['U+3000 ideographic space', '\u3000'],
  ]
  for (const [name, space] of unicodeSpaces) {
    it(`an email with ${name} after it does not match`, () => {
      expect(tenantFromCouncilMap({ email: `${EMAIL_A_OFFICER}${space}` }, map)).toBeNull()
    })
    it(`an email with ${name} before it does not match`, () => {
      expect(tenantFromCouncilMap({ email: `${space}${EMAIL_A_OFFICER}` }, map)).toBeNull()
    })
    it(`an email with ${name} inside ASCII spaces does not match`, () => {
      expect(tenantFromCouncilMap({ email: ` ${space} ${EMAIL_A_OFFICER} ` }, map)).toBeNull()
    })
  }
  it('an email with ASCII space, tab and new line around it matches', () => {
    expect(tenantFromCouncilMap({ email: ` \t${EMAIL_A_OFFICER}\r\n ` }, map)).toEqual({ council: 'council-a', role: 'officer' })
  })
  it('a Worker request with a U+00A0 after the email is 403 and reads nothing', async () => {
    const h = emailMapHarness()
    const res = await h.call(req('/data/index.json', { token: await emailToken(`${EMAIL_A_OFFICER}\u00a0`) }))
    expect(res.status).toBe(403)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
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

  it('wrangler.toml gives the order of changes for both directions (m-6)', () => {
    const comments = toml.split('\n').filter((l) => l.startsWith('#')).map((l) => l.slice(1).trim()).join(' ')
    expect(comments).toMatch(/to remove a council, change COUNCIL_MAP first, then ALLOWED_COUNCILS/i)
    expect(comments).toMatch(/to add a council, change ALLOWED_COUNCILS first, then COUNCIL_MAP/i)
  })

  it('.gitignore keeps a real map and a local wrangler file out of git, but not the example (m-1)', () => {
    const lines = readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8').split('\n').map((l) => l.trim())
    for (const rule of ['worker/COUNCIL_MAP.json', 'worker/COUNCIL_MAP*.json', '!worker/COUNCIL_MAP.example.json', 'worker/wrangler.local.toml']) {
      expect(lines, rule).toContain(rule)
    }
    // The ! rule must come after the pattern it undoes.
    expect(lines.indexOf('!worker/COUNCIL_MAP.example.json')).toBeGreaterThan(lines.indexOf('worker/COUNCIL_MAP*.json'))
  })

  it('the example map is valid for the councils of wrangler.toml and uses example domains only', () => {
    const text = readFileSync(new URL('../COUNCIL_MAP.example.json', import.meta.url), 'utf8')
    const councils = /^ALLOWED_COUNCILS = "([^"]+)"$/m.exec(toml)![1]!.split(',')
    const map = parseCouncilMap(text, new Set(councils))
    expect(map).not.toBeNull()
    for (const email of map!.emails.keys()) expect(email).toMatch(/@example\.(com|org)$/)
    const tenants = [...map!.emails.values()]
    for (const council of ['council-a', 'council-b']) {
      expect(tenants).toContainEqual({ council, role: 'officer' })
      expect(tenants).toContainEqual({ council, role: 'staff' })
    }
    const serviceCouncils = [...map!.serviceTokens.values()].map((t) => t.council).sort()
    expect(serviceCouncils).toEqual(['council-a', 'council-b'])
    // Every address in the file is an example address.
    for (const m of text.matchAll(/[^\s"]+@[^\s"]+/g)) expect(m[0]).toMatch(/@example\.(com|org)$/)
  })

  it('the example map is valid for the ALLOWED_COUNCILS of the staging checklist, and uses no other council (review 8 m-5)', () => {
    const text = readFileSync(new URL('../COUNCIL_MAP.example.json', import.meta.url), 'utf8')
    const checklist = readFileSync(new URL('../../doc/release/staging-setup-checklist.md', import.meta.url), 'utf8')
    const councils = /`ALLOWED_COUNCILS = "([^"]+)"`/.exec(checklist)![1]!.split(',')
    expect(councils).toEqual(['council-a', 'council-b'])
    expect(parseCouncilMap(text, new Set(councils))).not.toBeNull()
    const used = new Set((JSON.parse(text) as { council: string }[]).map((e) => e.council))
    expect([...used].sort()).toEqual(councils)
  })

  it('wrangler.toml has the same ALLOWED_COUNCILS as step 4.3.5 of the staging checklist (review 9)', () => {
    const checklist = readFileSync(new URL('../../doc/release/staging-setup-checklist.md', import.meta.url), 'utf8')
    const fromChecklist = /`ALLOWED_COUNCILS = "([^"]+)"`/.exec(checklist)![1]!
    const fromToml = /^ALLOWED_COUNCILS = "([^"]+)"$/m.exec(toml)![1]!
    expect(fromToml).toBe(fromChecklist)
    expect(fromToml).toBe('council-a,council-b')
  })
})

describe('the L3 Access runbook draft describes email_map (review 8 m-6)', () => {
  const runbook = readFileSync(new URL('../../doc/governance/l3-cloudflare-access-mfa-runbook-DRAFT.md', import.meta.url), 'utf8')

  it('stays a draft', () => {
    expect(runbook).toMatch(/^# .*DRAFT/m)
    expect(runbook).toContain('NOT DEPLOYED')
  })

  it('names email_map as the default, with the COUNCIL_MAP secret, exact emails, fail closed and One-time PIN only', () => {
    expect(runbook).toContain('CLAIM_SOURCE = "email_map"')
    expect(runbook).toMatch(/email_map[^\n]*default/i)
    expect(runbook).toContain('COUNCIL_MAP')
    expect(runbook).toMatch(/exact (?:email )?address/i)
    expect(runbook).toMatch(/fail(?:s)? closed/i)
    expect(runbook).toMatch(/One-time PIN only/)
    // token_claims is still described, as the other mode, not the default.
    expect(runbook).toContain('token_claims')
  })

  it('does not tell the owner to allow a whole email domain', () => {
    expect(runbook).not.toMatch(/@<council>\.gov\.uk/)
  })
})

