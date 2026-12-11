// Headers on every response, and the short plain-text error bodies.

/**
 * Enforced Content-Security-Policy. `style-src-attr 'unsafe-inline'` is needed
 * because the web app sets bar widths with React `style` attributes. It allows
 * style attributes only, not <style> elements or inline scripts.
 *
 * Review 10: `object-src 'none'` is explicit (not only through default-src),
 * and `form-action 'none'`: the app has no form (R-23 refuses one; the upload
 * is a fetch POST, which form-action does not govern).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

/**
 * Trusted Types in report-only mode (review 10). The browser reports each
 * string that would reach an HTML or script sink (innerHTML, a script src,
 * ...) in the console. There is no report endpoint, so nothing is sent. When
 * the owner decides, this directive moves into the enforced policy.
 */
export const CONTENT_SECURITY_POLICY_REPORT_ONLY = "require-trusted-types-for 'script'"

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'Content-Security-Policy-Report-Only': CONTENT_SECURITY_POLICY_REPORT_ONLY,
}

const VARY_TOKEN = 'Cf-Access-Jwt-Assertion'

/** Headers that must never leave the Worker (CORS, validators, cookies). */
const DROPPED = /^(access-control-|etag$|last-modified$|set-cookie$|age$|expires$|pragma$)/i

const STATUS_TEXT: Readonly<Record<number, string>> = {
  400: 'Bad request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not found',
  405: 'Method not allowed',
  411: 'Length required',
  413: 'Payload too large',
  415: 'Unsupported media type',
  422: 'Unprocessable content',
  429: 'Too many requests',
  500: 'Server error',
  503: 'Service unavailable',
}

/** Sets the security headers on `headers` and removes the dropped ones. */
export function applySecurityHeaders(headers: Headers): void {
  const names = [...headers.keys()]
  for (const name of names) if (DROPPED.test(name)) headers.delete(name)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value)
  const vary = (headers.get('Vary') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v && v !== '*' && v.toLowerCase() !== VARY_TOKEN.toLowerCase())
  headers.set('Vary', [...vary, VARY_TOKEN].join(', '))
}

/** A short plain-text response. The body never holds a path, key or claim. */
export function plain(status: number, extra: Record<string, string> = {}): Response {
  const text = STATUS_TEXT[status] ?? 'Error'
  return new Response(`${text}\n`, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...extra },
  })
}

/** The last step for every response: security headers, and no body for HEAD. */
export function finalize(request: Request, response: Response): Response {
  const headers = new Headers(response.headers)
  applySecurityHeaders(headers)
  const noBody = request.method === 'HEAD' || response.status === 204 || response.status === 304
  if (noBody && response.body) void response.body.cancel().catch(() => undefined)
  return new Response(noBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
