// ISO-07 / L3 stage 1 (owner decision 12 Dec 2026): a signed-in user with no
// council_id claim gets the council from COUNCIL_EMAIL_MAP, matched on the
// verified `email` claim of the Access token. A council_id claim always wins
// (stage 2: each council's own login). Never from a path, query, header or
// cookie. Synthetic addresses only.
import { CANARY } from '@council/fixtures/councils'
import { describe, expect, it } from 'vitest'
import { councilFromClaims, parseEmailMap } from './claims'
import { readConfig } from './config'
import { SNAPSHOT_ID, harness, makeEnv, req, signToken, standardClaims } from './test/helpers'

const MAP = [
  'officer.one@council-a.example.test=council-a',
  'lead@council-b.example.test=council-b:staff',
  '@council-c.example.test=council-c',
].join(';')

const ALLOWED = new Set(['council-a', 'council-b', 'council-c'])

/** A verified token with an email and no council_id claim. */
function emailToken(email: unknown, extra: Record<string, unknown> = {}) {
  return signToken(standardClaims({ council_id: undefined, email, ...extra }))
}

describe('parseEmailMap', () => {
  it('reads exact emails, domains and optional roles, lower-cased', () => {
    const map = parseEmailMap(' Officer.One@Council-A.example.test = council-a ;\n@COUNCIL-C.example.test=council-c', ALLOWED)
    expect(map).not.toBeNull()
    expect(map!.emails.get('officer.one@council-a.example.test')).toEqual({ council: 'council-a', role: 'officer' })
    expect(map!.domains.get('council-c.example.test')).toEqual({ council: 'council-c', role: 'officer' })
  })

  it('an absent or empty map is an empty map, not an error', () => {
    expect(parseEmailMap(undefined, ALLOWED)).toEqual({ emails: new Map(), domains: new Map() })
    expect(parseEmailMap('  ', ALLOWED)).toEqual({ emails: new Map(), domains: new Map() })
  })

  it.each([
    ['no equals sign', 'officer@council-a.example.test'],
    ['council not allowed', 'officer@council-a.example.test=council-z'],
    ['unsafe council', 'officer@council-a.example.test=../council-b'],
    ['unknown role', 'officer@council-a.example.test=council-a:admin'],
    ['not an email', 'officer=council-a'],
    ['two at signs', 'a@b@council-a.example.test=council-a'],
    ['bad domain', '@council a.example.test=council-a'],
    ['same key twice', 'a@council-a.example.test=council-a;a@council-a.example.test=council-b'],
    ['same key twice, other case', 'a@council-a.example.test=council-a;A@Council-A.example.test=council-b'],
    ['non-ASCII key (Kelvin sign)', '\u212aim@council-a.example.test=council-a'],
    ['non-ASCII domain key', '@\u212aent.example.test=council-c'],
    ['not a string', 7],
  ])('a bad map is refused (%s), so the Worker fails closed', (_name, raw) => {
    expect(parseEmailMap(raw, ALLOWED)).toBeNull()
  })
})

describe('councilFromClaims with the email map', () => {
  const map = parseEmailMap(MAP, ALLOWED)!

  it('an exact email gives its council and role', () => {
    expect(councilFromClaims({ email: 'officer.one@council-a.example.test' }, ALLOWED, map)).toEqual({ council: 'council-a', role: 'officer' })
    expect(councilFromClaims({ email: 'lead@council-b.example.test' }, ALLOWED, map)).toEqual({ council: 'council-b', role: 'staff' })
  })

  it('the email match ignores case and outer spaces', () => {
    expect(councilFromClaims({ email: ' OFFICER.ONE@Council-A.Example.Test ' }, ALLOWED, map)?.council).toBe('council-a')
  })

  it('a domain entry matches that exact domain only', () => {
    expect(councilFromClaims({ email: 'anyone@council-c.example.test' }, ALLOWED, map)?.council).toBe('council-c')
    expect(councilFromClaims({ email: 'x@sub.council-c.example.test' }, ALLOWED, map)).toBeNull()
    expect(councilFromClaims({ email: 'x@council-c.example.test.evil.test' }, ALLOWED, map)).toBeNull()
    expect(councilFromClaims({ email: 'x@evilcouncil-c.example.test' }, ALLOWED, map)).toBeNull()
  })

  it.each([
    ['unknown email', 'stranger@other.example.test'],
    ['email as an array', ['officer.one@council-a.example.test']],
    ['email as a number', 7],
    ['empty email', ''],
    ['two at signs', 'officer.one@council-a.example.test@x.test'],
    ['null email', null],
    ['email as an object', { address: 'officer.one@council-a.example.test' }],
    ['trailing dot', 'officer.one@council-a.example.test.'],
    ['plus tag on an exact entry', 'officer.one+x@council-a.example.test'],
    ['quoted local part', '"officer.one"@council-a.example.test'],
    ['Kelvin sign that lower-cases to k', '\u212aim@council-a.example.test'],
    ['Kelvin sign in a domain', 'x@\u212aent.example.test'],
    ['zero-width space', 'officer.one\u200b@council-a.example.test'],
  ])('no council for %s', (_name, email) => {
    expect(councilFromClaims({ email }, ALLOWED, map)).toBeNull()
  })

  it('a council_id claim wins over the email map (stage 2)', () => {
    expect(councilFromClaims({ council_id: 'council-a', email: 'lead@council-b.example.test' }, ALLOWED, map)?.council).toBe('council-a')
  })

  it('a bad council_id claim never falls back to the email map', () => {
    expect(councilFromClaims({ council_id: 'council-z', email: 'officer.one@council-a.example.test' }, ALLOWED, map)).toBeNull()
    expect(councilFromClaims({ council_id: null, email: 'officer.one@council-a.example.test' }, ALLOWED, map)).toBeNull()
    expect(councilFromClaims({ council_id: '', email: 'officer.one@council-a.example.test' }, ALLOWED, map)).toBeNull()
  })

  it('unicode space around an email does not match; ASCII space still does (review 8 m-1)', () => {
    const address = 'officer.one@council-a.example.test'
    expect(councilFromClaims({ email: ` ${address} ` }, ALLOWED, map)?.council).toBe('council-a')
    for (const padded of [`\u00a0${address}`, `${address}\u00a0`, `\ufeff${address}`, `\u2028${address}`, `\u3000${address}`]) {
      expect(councilFromClaims({ email: padded }, ALLOWED, map), padded).toBeNull()
    }
    expect(parseEmailMap(`\u00a0${address}=council-a`, ALLOWED)).toBeNull()
  })

  it('a Kelvin-sign address does not match an ASCII entry for it (review M1)', () => {
    const kmap = parseEmailMap('kim@council-a.example.test=council-a;@kent.example.test=council-c', ALLOWED)!
    expect(councilFromClaims({ email: 'kim@council-a.example.test' }, ALLOWED, kmap)?.council).toBe('council-a')
    expect(councilFromClaims({ email: '\u212aim@council-a.example.test' }, ALLOWED, kmap)).toBeNull()
    expect(councilFromClaims({ email: 'x@\u212aent.example.test' }, ALLOWED, kmap)).toBeNull()
  })

  it('an exact address wins over a domain entry for another council', () => {
    const both = parseEmailMap('boss@council-c.example.test=council-a;@council-c.example.test=council-c', ALLOWED)!
    expect(councilFromClaims({ email: 'boss@council-c.example.test' }, ALLOWED, both)?.council).toBe('council-a')
    expect(councilFromClaims({ email: 'other@council-c.example.test' }, ALLOWED, both)?.council).toBe('council-c')
  })

  it('a council_role claim does not change the role from the email map', () => {
    expect(councilFromClaims({ email: 'officer.one@council-a.example.test', council_role: 'staff' }, ALLOWED, map)?.role).toBe('officer')
  })

  it('with no map, an email gives no council (as before)', () => {
    expect(councilFromClaims({ email: 'officer.one@council-a.example.test' }, ALLOWED)).toBeNull()
  })
})

describe('readConfig and COUNCIL_EMAIL_MAP', () => {
  it('a bad map makes the config invalid (500, never allows)', () => {
    expect(readConfig(makeEnv({ COUNCIL_EMAIL_MAP: 'nonsense' } as never))).toBeNull()
  })
  it('no map is fine', () => {
    expect(readConfig(makeEnv())).not.toBeNull()
  })
})

describe('ISO-07 email map through the Worker', () => {
  it('a mapped email with no claim reads its own council data only', async () => {
    const h = harness({ COUNCIL_EMAIL_MAP: MAP } as never)
    const token = await emailToken('officer.one@council-a.example.test')
    const res = await h.call(
      req(`/data/${SNAPSHOT_ID}/overview.json?council=council-b&email=lead@council-b.example.test`, {
        token,
        headers: { 'X-Council': 'council-b', 'Cf-Access-Authenticated-User-Email': 'lead@council-b.example.test' },
      }),
    )
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('"council_id":"council-a"')
    expect(body).not.toContain(CANARY)
    expect(h.env.SNAPSHOTS.gets).toEqual([`snapshots/council-a/${SNAPSHOT_ID}/overview.json`])
  })

  it('an unmapped email is 403 and reads nothing', async () => {
    const h = harness({ COUNCIL_EMAIL_MAP: MAP } as never)
    const res = await h.call(req('/data/index.json', { token: await emailToken('stranger@other.example.test') }))
    expect(res.status).toBe(403)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })

  it('an email header without a token is still 401', async () => {
    const h = harness({ COUNCIL_EMAIL_MAP: MAP } as never)
    const res = await h.call(req('/data/index.json', { headers: { 'Cf-Access-Authenticated-User-Email': 'officer.one@council-a.example.test' } }))
    expect(res.status).toBe(401)
  })

  it('a bad map is 500 and reads nothing', async () => {
    const h = harness({ COUNCIL_EMAIL_MAP: 'officer@x.example.test=council-z' } as never)
    const res = await h.call(req('/data/index.json', { token: await emailToken('officer@x.example.test') }))
    expect(res.status).toBe(500)
    expect(h.env.SNAPSHOTS.gets).toEqual([])
  })
})
