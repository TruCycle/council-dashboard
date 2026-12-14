import { describe, expect, it } from 'vitest'
import { CONTENT_SECURITY_POLICY, SECURITY_HEADERS, finalize } from './headers'

/** The directives of a policy, by name. */
function directives(policy: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const part of policy.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/)
    if (name) out.set(name, values.join(' '))
  }
  return out
}

/** The policy before review 10. Each of its directives stays; only form-action is made stricter. */
const BEFORE_REVIEW_10 = directives(
  "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
)

describe('security headers (review 10, step 2)', () => {
  const csp = directives(CONTENT_SECURITY_POLICY)

  it("the CSP refuses forms, a base element, plugins and framing: form-action, base-uri, object-src and frame-ancestors are 'none'", () => {
    for (const name of ['form-action', 'base-uri', 'object-src', 'frame-ancestors']) expect(csp.get(name), name).toBe("'none'")
  })

  it('the CSP keeps every directive it had before, with the same value (form-action only gets stricter)', () => {
    for (const [name, value] of BEFORE_REVIEW_10) {
      expect(csp.has(name), name).toBe(true)
      if (name !== 'form-action') expect(csp.get(name), name).toBe(value)
    }
  })

  it('no directive is given twice', () => {
    const names = CONTENT_SECURITY_POLICY.split(';').map((p) => p.trim().split(/\s+/)[0])
    expect(new Set(names).size).toBe(names.length)
  })

  it('Referrer-Policy is no-referrer', () => {
    expect(SECURITY_HEADERS['Referrer-Policy']).toBe('no-referrer')
  })

  it('every response gets the CSP and the Referrer-Policy, also when the response set others', () => {
    const res = finalize(
      new Request('https://dash.test/'),
      new Response('x', { headers: { 'Content-Security-Policy': "default-src *; form-action *", 'Referrer-Policy': 'unsafe-url' } }),
    )
    expect(res.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY)
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })
})

describe('Trusted Types, report-only (review 10, step 3)', () => {
  it("a separate Content-Security-Policy-Report-Only header asks for require-trusted-types-for 'script'", () => {
    expect(SECURITY_HEADERS['Content-Security-Policy-Report-Only']).toBe("require-trusted-types-for 'script'")
  })

  it('the report-only policy names no report endpoint, so nothing is sent anywhere', () => {
    expect(SECURITY_HEADERS['Content-Security-Policy-Report-Only']).not.toMatch(/report-uri|report-to/)
    expect(Object.keys(SECURITY_HEADERS).map((h) => h.toLowerCase())).not.toContain('reporting-endpoints')
    expect(Object.keys(SECURITY_HEADERS).map((h) => h.toLowerCase())).not.toContain('report-to')
  })

  it('the enforced CSP does not require Trusted Types yet', () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain('require-trusted-types-for')
    expect(CONTENT_SECURITY_POLICY).not.toContain('trusted-types')
  })

  it('every response gets the report-only header', () => {
    const res = finalize(new Request('https://dash.test/'), new Response('x', { headers: { 'Content-Security-Policy-Report-Only': "default-src *" } }))
    expect(res.headers.get('content-security-policy-report-only')).toBe("require-trusted-types-for 'script'")
  })
})
