import { describe, expect, it } from 'vitest'
import { CLOCK_SKEW_SECONDS, JwksCache, verifyAccessJwt, type VerifyOptions } from './jwt'
import { AUD, ISSUER, KID, TEAM_DOMAIN, b64url, jwks, signToken, standardClaims, testKeys } from './test/helpers'

function cache(calls: string[] = [], now = () => Date.now()) {
  return new JwksCache(async (url) => {
    calls.push(url)
    return jwks()
  }, now)
}

function options(extra: Partial<VerifyOptions> = {}): VerifyOptions {
  return {
    teamDomain: TEAM_DOMAIN,
    audience: AUD,
    keys: cache(),
    nowSeconds: Math.floor(Date.now() / 1000),
    ...extra,
  }
}

describe('JWT verifier', () => {
  it('accepts a good RS256 token and returns its claims', async () => {
    const token = await signToken(standardClaims())
    const result = await verifyAccessJwt(token, options())
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.payload.council_id).toBe('council-a')
  })

  it('accepts aud as a single string', async () => {
    const token = await signToken(standardClaims({ aud: AUD }))
    expect((await verifyAccessJwt(token, options())).ok).toBe(true)
  })

  it('fetches the JWKS from the team certs address', async () => {
    const calls: string[] = []
    const token = await signToken(standardClaims())
    await verifyAccessJwt(token, options({ keys: cache(calls) }))
    expect(calls).toEqual([`https://${TEAM_DOMAIN}/cdn-cgi/access/certs`])
  })

  it('caches the JWKS within the TTL and fetches again after it', async () => {
    const calls: string[] = []
    let now = 1_000_000
    const keys = cache(calls, () => now)
    const token = await signToken(standardClaims())
    await verifyAccessJwt(token, options({ keys }))
    await verifyAccessJwt(token, options({ keys }))
    expect(calls).toHaveLength(1)
    now += 10 * 60_000
    await verifyAccessJwt(token, options({ keys }))
    expect(calls).toHaveLength(2)
  })

  it('refetches at most once for an unknown kid, then refuses', async () => {
    const calls: string[] = []
    let now = 1_000_000
    const keys = cache(calls, () => now)
    const good = await signToken(standardClaims())
    await verifyAccessJwt(good, options({ keys }))
    now += 60_000
    const unknown = await signToken(standardClaims(), { header: { kid: 'other-kid' } })
    expect(await verifyAccessJwt(unknown, options({ keys }))).toEqual({ ok: false, reason: 'invalid' })
    expect(await verifyAccessJwt(unknown, options({ keys }))).toEqual({ ok: false, reason: 'invalid' })
    expect(calls).toHaveLength(2)
  })

  it('reports a JWKS fetch failure as unavailable, never as valid', async () => {
    const token = await signToken(standardClaims())
    const keys = new JwksCache(async () => {
      throw new Error('down')
    }, Date.now)
    expect(await verifyAccessJwt(token, options({ keys }))).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('refuses a JWKS that is not a key set', async () => {
    const token = await signToken(standardClaims())
    const keys = new JwksCache(async () => ({ nope: true }), Date.now)
    expect((await verifyAccessJwt(token, options({ keys }))).ok).toBe(false)
  })

  const bad: [string, () => Promise<string>][] = [
    ['empty', async () => ''],
    ['two parts', async () => 'a.b'],
    ['four parts', async () => `${await signToken(standardClaims())}.x`],
    ['not base64url', async () => 'a*b.c.d'],
    ['header not JSON', async () => `${b64url('nope')}.${b64url('{}')}.x`],
    [
      'alg none',
      async () => `${b64url(JSON.stringify({ alg: 'none', kid: KID }))}.${b64url(JSON.stringify(standardClaims()))}.`,
    ],
    ['alg RS512 label', async () => signToken(standardClaims(), { header: { alg: 'RS512' } })],
    ['alg PS256 label', async () => signToken(standardClaims(), { header: { alg: 'PS256' } })],
    [
      'HS256 with the public key as secret',
      async () => {
        const { publicJwk } = await testKeys()
        const header = b64url(JSON.stringify({ alg: 'HS256', kid: KID }))
        const body = b64url(JSON.stringify(standardClaims()))
        const secret = new TextEncoder().encode(JSON.stringify(publicJwk))
        const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
        const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`))
        return `${header}.${body}.${b64url(new Uint8Array(sig))}`
      },
    ],
    ['no kid', async () => signToken(standardClaims(), { header: { kid: undefined } })],
    ['crit header', async () => signToken(standardClaims(), { header: { crit: ['exp'] } })],
    ['wrong kid', async () => signToken(standardClaims(), { header: { kid: 'nope' } })],
    [
      'signed with another key',
      async () => signToken(standardClaims(), { key: (await testKeys()).otherPrivateKey }),
    ],
    [
      'payload changed after signing',
      async () => {
        const [h, , s] = (await signToken(standardClaims())).split('.')
        return `${h}.${b64url(JSON.stringify(standardClaims({ council_id: 'council-b' })))}.${s}`
      },
    ],
    ['wrong iss', async () => signToken(standardClaims({ iss: 'https://evil.example-access.test' }))],
    ['iss with trailing slash', async () => signToken(standardClaims({ iss: `${ISSUER}/` }))],
    ['wrong aud', async () => signToken(standardClaims({ aud: ['other-aud'] }))],
    ['aud missing', async () => signToken(standardClaims({ aud: undefined }))],
    ['exp missing', async () => signToken(standardClaims({ exp: undefined }))],
    ['exp not a number', async () => signToken(standardClaims({ exp: String(Math.floor(Date.now() / 1000) + 600) }))],
    [
      'expired beyond skew',
      async () => signToken(standardClaims({ exp: Math.floor(Date.now() / 1000) - CLOCK_SKEW_SECONDS - 5 })),
    ],
    [
      'nbf in the future beyond skew',
      async () => signToken(standardClaims({ nbf: Math.floor(Date.now() / 1000) + CLOCK_SKEW_SECONDS + 30 })),
    ],
    [
      'iat in the future beyond skew',
      async () => signToken(standardClaims({ iat: Math.floor(Date.now() / 1000) + CLOCK_SKEW_SECONDS + 30 })),
    ],
    ['payload is an array', async () => signToken([1, 2] as unknown as Record<string, unknown>)],
    ['very long token', async () => 'a'.repeat(20_000)],
  ]

  for (const [name, make] of bad) {
    it(`refuses: ${name}`, async () => {
      const result = await verifyAccessJwt(await make(), options())
      expect(result.ok).toBe(false)
    })
  }

  it('allows the stated clock skew and no more', async () => {
    const now = Math.floor(Date.now() / 1000)
    const inSkew = await signToken(standardClaims({ exp: now - CLOCK_SKEW_SECONDS + 5, nbf: now + CLOCK_SKEW_SECONDS - 5 }))
    expect((await verifyAccessJwt(inSkew, options({ nowSeconds: now }))).ok).toBe(true)
    expect(CLOCK_SKEW_SECONDS).toBeLessThanOrEqual(60)
  })
})
