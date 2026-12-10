import { afterEach, describe, expect, it, vi } from 'vitest'
import { sendUpload, UploadError } from './upload'

afterEach(() => {
  vi.restoreAllMocks()
})

const CSV = new TextEncoder().encode('period_start\n').buffer

function reply(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

describe('sendUpload', () => {
  it('sends one POST to the same-origin path /upload/<dataset>, as text/csv, and returns the quarantine receipt', async () => {
    const spy = reply(202, { upload_id: 'upl-t-0009', status: 'in_quarantine' })
    await expect(sendUpload('flytipping_clearance', CSV)).resolves.toEqual({ upload_id: 'upl-t-0009', status: 'in_quarantine' })
    expect(spy).toHaveBeenCalledTimes(1)
    const [input, init] = spy.mock.calls[0]!
    expect(input).toBe('/upload/flytipping_clearance')
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({ 'Content-Type': 'text/csv' })
    expect(init?.body).toBe(CSV)
    expect(init?.credentials).toBe('same-origin')
  })

  it('refuses a dataset that is not in UPLOAD_DATASETS, before any request', async () => {
    const spy = reply(202, {})
    await expect(sendUpload('../data/index' as never, CSV)).rejects.toThrow(RangeError)
    expect(spy).not.toHaveBeenCalled()
  })

  it('fails with the status when the server does not answer 202', async () => {
    reply(422, '')
    await expect(sendUpload('reuse_shop_tonnage', CSV)).rejects.toEqual(new UploadError(422))
  })

  it('fails when the 202 reply is not a quarantine receipt', async () => {
    reply(202, { upload_id: 'x', status: 'accepted' })
    await expect(sendUpload('reuse_shop_tonnage', CSV)).rejects.toBeInstanceOf(UploadError)
  })
})
