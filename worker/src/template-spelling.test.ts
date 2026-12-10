// Review 5 m-B: only the exact allow-listed template paths reach ASSETS. Any
// other spelling of a template path (a trailing slash, dot segments, an
// encoded dot, a backslash) gets the answer of an unknown CSV path.
import { UPLOAD_DATASETS } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { isServableAppPath, rawPathname } from './paths'
import { ORIGIN, harness, req, tokenFor, type Harness } from './test/helpers'

/**
 * A request whose `url` is the raw spelling. The fetch Request of Node
 * resolves dot segments when it is made, so the raw text is set afterwards.
 */
function rawRequest(rawPath: string, token: string | null, method = 'GET'): Request {
  const request = req('/', { token, method })
  Object.defineProperty(request, 'url', { value: `${ORIGIN}${rawPath}` })
  return request
}

async function answer(h: Harness, request: Request) {
  const res = await h.call(request)
  return {
    status: res.status,
    headers: [...res.headers.entries()].sort(([a], [b]) => a.localeCompare(b)),
    body: await res.text(),
  }
}

const TEMPLATE = '/templates/bulky_waste_collections.csv'
const UNKNOWN_CSV = '/templates/resident_list.csv'

const OTHER_SPELLINGS = [
  `${TEMPLATE}/`,
  `${TEMPLATE}//`,
  '/data/../templates/bulky_waste_collections.csv',
  '/DATA/../templates/bulky_waste_collections.csv',
  '/x/../templates/bulky_waste_collections.csv',
  '/templates/./bulky_waste_collections.csv',
  '/templates/../templates/bulky_waste_collections.csv',
  '/data/%2e%2e/templates/bulky_waste_collections.csv',
  '/templates/%2E/bulky_waste_collections.csv',
  '/templates\\bulky_waste_collections.csv',
  '/data/..\\templates/bulky_waste_collections.csv',
]

describe('m-B: template paths, exact spelling only', () => {
  it('rawPathname keeps the path as sent', () => {
    expect(rawPathname('https://h.example.test/data/../x?q=1#f')).toBe('/data/../x')
    expect(rawPathname('https://h.example.test')).toBe('/')
    expect(rawPathname('https://h.example.test?q')).toBe('/')
    expect(rawPathname('https://h.example.test\\x')).toBe('\\x')
    expect(rawPathname('/relative')).toBeNull()
  })

  it('isServableAppPath refuses a trailing slash after a refused extension', () => {
    for (const dataset of UPLOAD_DATASETS) {
      expect(isServableAppPath(`/templates/${dataset}.csv/`), dataset).toBe(false)
      expect(isServableAppPath(`/templates/${dataset}.csv//`), dataset).toBe(false)
    }
    for (const path of ['/x.json/', '/x.geojson/', '/assets/app.js.map/', '/x.csv/', '/X.JSON/']) {
      expect(isServableAppPath(path), path).toBe(false)
    }
    expect(isServableAppPath('/zones/')).toBe(true)
  })

  for (const method of ['GET', 'HEAD']) {
    it(`${method}: every other spelling of a template gets the unknown-CSV answer, and ASSETS is not asked`, async () => {
      const token = await tokenFor('council-a')
      const want = await answer(harness(), rawRequest(UNKNOWN_CSV, token, method))
      expect(want.status).toBe(404)
      for (const spelling of OTHER_SPELLINGS) {
        const h = harness()
        expect(await answer(h, rawRequest(spelling, token, method)), spelling).toEqual(want)
        expect(h.env.ASSETS.calls, spelling).toEqual([])
      }
    })
  }

  it('without a token, every spelling gets 401, as an unknown path does', async () => {
    const want = await answer(harness(), rawRequest(UNKNOWN_CSV, null))
    expect(want.status).toBe(401)
    for (const spelling of OTHER_SPELLINGS) {
      expect(await answer(harness(), rawRequest(spelling, null)), spelling).toEqual(want)
    }
  })

  it('the exact template paths are still served, with the raw spelling equal to the path', async () => {
    const token = await tokenFor('council-a')
    for (const dataset of UPLOAD_DATASETS) {
      const h = harness()
      const path = `/templates/${dataset}.csv`
      expect((await h.call(rawRequest(path, token))).status, dataset).toBe(200)
      expect(h.env.ASSETS.calls).toEqual([path])
    }
    const h = harness()
    expect((await h.call(rawRequest('/templates/bulky_waste_collections.csv?x=1', token))).status).toBe(200)
  })

  it('a dot-segment spelling of an app route is refused too (no other spelling reaches ASSETS)', async () => {
    const h = harness()
    const token = await tokenFor('council-a')
    expect((await h.call(rawRequest('/zones', token))).status).toBe(200)
    expect((await h.call(rawRequest('/x/../zones', token))).status).toBe(404)
    expect(h.env.ASSETS.calls).toEqual(['/zones'])
  })
})
