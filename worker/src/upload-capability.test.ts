// The server upload flag (review 4 SF-1, D-38): only the exact string "true"
// turns the route on. upload-flag.test.ts tests the paths, methods and the
// rules of the route when it is on.
import { describe, expect, it } from 'vitest'
import { GOOD_CSV, harness, req, tokenFor, uploadRequest } from './test/helpers'

describe('Worker upload capability', () => {
  const disabled: [string, unknown][] = [
    ['absent', undefined],
    ['false string', 'false'],
    ['empty string', ''],
    ['boolean false', false],
    ['boolean true', true],
    ['number one', 1],
    ['string one', '1'],
    ['uppercase TRUE', 'TRUE'],
    ['padded true', ' true '],
    ['yes', 'yes'],
    ['null', null],
  ]

  for (const [name, value] of disabled) {
    it(`refuses a valid authenticated upload with no writes when ${name}`, async () => {
      const h = harness()
      Object.assign(h.env, { UPLOADS_ENABLED: value })
      if (name === 'absent') Reflect.deleteProperty(h.env, 'UPLOADS_ENABLED')
      const response = await h.call(uploadRequest(await tokenFor(), GOOD_CSV))
      // The same answer as a POST to an unknown path (review 5 m-A).
      expect(response.status).toBe(405)
      expect(response.headers.get('allow')).toBe('GET, HEAD')
      expect(await response.text()).toBe('Method not allowed\n')
      expect(response.headers.get('cache-control')).toBe('private, no-store')
      expect(h.env.UPLOADS.puts).toEqual([])
      expect(h.env.UPLOADS.lists).toEqual([])
      expect(h.env.SNAPSHOTS.gets).toEqual([])
      expect(h.env.ASSETS.calls).toEqual([])
    })
  }

  it('accepts a valid upload only with the exact string true', async () => {
    const h = harness()
    Object.assign(h.env, { UPLOADS_ENABLED: 'true' })
    const response = await h.call(uploadRequest(await tokenFor(), GOOD_CSV))
    expect(response.status).toBe(202)
    expect(h.env.UPLOADS.puts).toHaveLength(1)
  })

  it('keeps read access available when uploads are disabled', async () => {
    const h = harness()
    Reflect.deleteProperty(h.env, 'UPLOADS_ENABLED')
    const response = await h.call(req('/data/index.json', { token: await tokenFor() }))
    expect(response.status).toBe(200)
    expect(h.env.UPLOADS.puts).toEqual([])
  })

  it('does not read the upload body while the capability is off', async () => {
    const h = harness({ UPLOADS_ENABLED: 'false' })
    const request = uploadRequest(await tokenFor(), GOOD_CSV)
    Object.defineProperty(request, 'body', {
      get() { throw new Error('Disabled uploads must not read the body') },
    })
    const response = await h.call(request)
    expect(response.status).toBe(405)
    expect(h.env.UPLOADS.puts).toEqual([])
  })
})
