// Staging 503 of 11 Dec 2026: the key-set fetch uses redirect: 'error'
// (index.ts, fetchJwksOverNetwork). The Workers runtime accepts that mode only
// with the fetch_redirect_error flag or a compatibility date from 2026-12-22.
// Without it, fetch throws before it sends, the key set is "unavailable" and
// every signed-in request gets 503.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')
const index = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')

describe('Worker runtime supports redirect: "error"', () => {
  it('the key-set fetch still refuses redirects', () => {
    expect(index).toMatch(/redirect:\s*'error'/)
  })

  it('wrangler.toml turns on fetch_redirect_error or uses a date from 2026-12-22', () => {
    const date = /^compatibility_date = "(\d{4}-\d{2}-\d{2})"$/m.exec(toml)?.[1] ?? ''
    const flags = /^compatibility_flags = \[([^\]]*)\]$/m.exec(toml)?.[1] ?? ''
    expect(date >= '2026-12-22' || /"fetch_redirect_error"/.test(flags)).toBe(true)
    expect(flags).not.toMatch(/no_fetch_redirect_error/)
  })
})
