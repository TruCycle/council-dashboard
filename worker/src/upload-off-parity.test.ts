// Review 5 m-A: with the server upload flag off (D-38), an /upload path must
// not be told apart from an unknown path. The reference is the same path with
// `upload` changed to `uploadx`: an unknown path outside /data/, which goes
// through the same method, token and council checks, then to ASSETS.
// For every method and token state, both requests get the same status, the
// same headers and the same body, and nothing is listed or stored.
import { describe, expect, it } from 'vitest'
import { GOOD_CSV, ORIGIN, harness, req, signToken, standardClaims, testKeys, tokenFor, type Harness } from './test/helpers'

const PAIRS: [string, string][] = [
  ['/upload', '/uploadx'],
  ['/upload/', '/uploadx/'],
  ['/upload/bulky_waste_collections', '/uploadx/bulky_waste_collections'],
  ['/upload/flytipping_clearance', '/uploadx/flytipping_clearance'],
  ['/UPLOAD/bulky_waste_collections', '/UPLOADX/bulky_waste_collections'],
  ['/Upload/reuse_shop_tonnage', '/Uploadx/reuse_shop_tonnage'],
  ['/upload/unknown', '/uploadx/unknown'],
  ['/upload/x/y', '/uploadx/x/y'],
  ['/upload/bulky_waste_collections.csv', '/uploadx/bulky_waste_collections.csv'],
  ['/upload/x.json', '/uploadx/x.json'],
]

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'FOO']
const WITH_BODY = new Set(['POST', 'PUT', 'PATCH'])

type TokenState = { name: string; token: () => Promise<string | null>; keySetDown?: boolean }

const TOKEN_STATES: TokenState[] = [
  { name: 'no token', token: async () => null },
  { name: 'officer token', token: () => tokenFor('council-a') },
  { name: 'staff token', token: () => tokenFor('council-a', 'staff') },
  { name: 'council-b token', token: () => tokenFor('council-b') },
  { name: 'token signed by another key', token: async () => signToken(standardClaims(), { key: (await testKeys()).otherPrivateKey }) },
  { name: 'expired token', token: () => signToken(standardClaims({ exp: Math.floor(Date.now() / 1000) - 120 })) },
  { name: 'council not allowed', token: () => tokenFor('council-z') },
  { name: 'bad role', token: () => tokenFor('council-a', 'admin') },
  { name: 'not a token', token: async () => 'not-a-token' },
  { name: 'key set not reachable', token: () => tokenFor('council-a'), keySetDown: true },
]

function makeHarness(state: TokenState): Harness {
  if (!state.keySetDown) return harness({ UPLOADS_ENABLED: 'false' })
  return harness({ UPLOADS_ENABLED: 'false' }, {
    fetchJwks: async () => {
      throw new Error('down')
    },
  })
}

function build(path: string, method: string, token: string | null): Request {
  const body = WITH_BODY.has(method) ? GOOD_CSV : null
  return req(path, {
    method,
    token,
    headers: {
      'content-type': 'text/csv',
      'sec-fetch-site': 'same-origin',
      origin: ORIGIN,
      ...(body ? { 'content-length': String(new TextEncoder().encode(body).byteLength) } : {}),
    },
    body,
  })
}

async function snapshot(h: Harness, request: Request) {
  const res = await h.call(request)
  return {
    status: res.status,
    headers: [...res.headers.entries()].sort(([a], [b]) => a.localeCompare(b)),
    body: await res.text(),
    assetCalls: h.env.ASSETS.calls.length,
    dataReads: h.env.SNAPSHOTS.gets.length,
    uploadLists: h.env.UPLOADS.lists.length,
    uploadPuts: h.env.UPLOADS.puts.length,
  }
}

describe('m-A: flag off, /upload answers exactly like an unknown path', () => {
  for (const state of TOKEN_STATES) {
    for (const method of METHODS) {
      it(`${method}, ${state.name}: every /upload path equals its /uploadx twin`, async () => {
        const token = await state.token()
        for (const [uploadPath, unknownPath] of PAIRS) {
          const got = await snapshot(makeHarness(state), build(uploadPath, method, token))
          const want = await snapshot(makeHarness(state), build(unknownPath, method, token))
          expect(got, `${method} ${uploadPath} vs ${unknownPath}`).toEqual(want)
          expect(got.uploadLists + got.uploadPuts, uploadPath).toBe(0)
        }
      })
    }
  }

  it('the reference class is not a 404 shortcut: an app path with a token gets the app, without one 401', async () => {
    const token = await tokenFor('council-a')
    const withToken = await snapshot(harness(), build('/upload/bulky_waste_collections', 'GET', token))
    expect(withToken.status).toBe(200)
    expect(withToken.assetCalls).toBe(1)
    expect((await snapshot(harness(), build('/upload/bulky_waste_collections', 'GET', null))).status).toBe(401)
    expect((await snapshot(harness(), build('/upload/bulky_waste_collections', 'POST', token))).status).toBe(405)
  })
})
