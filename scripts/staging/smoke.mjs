// Smoke test of the staging Worker behind Cloudflare Access.
// OWNER-RUN ONLY. It reads every input from environment variables. It never
// reads a file or an argument for a credential, and it never prints one.
//
//   STAGING_HOST                The staging host name only, e.g. dash-staging.example.org
//   CF_ACCESS_CLIENT_ID_A       Service token of council-a (Client ID)
//   CF_ACCESS_CLIENT_SECRET_A   Service token of council-a (Client Secret)
//   CF_ACCESS_CLIENT_ID_B       Service token of council-b (Client ID)
//   CF_ACCESS_CLIENT_SECRET_B   Service token of council-b (Client Secret)
//
// Usage: node scripts/staging/smoke.mjs
// Exit code: 0 when every check passes, 1 when a check fails, 2 when an input
// is missing or bad.
//
// It expects the staging setup of doc/release/staging-setup-checklist.md:
// the showcase snapshot of council-a in the bucket (and no council-b data),
// both service tokens mapped as role "officer", and UPLOADS_ENABLED "false".
//
// Tests only: SMOKE_ALLOW_HTTP_LOCALHOST=1 lets STAGING_HOST be
// localhost:<port> or 127.0.0.1:<port> over plain HTTP (a local mock server).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const TIMEOUT_MS = 15_000
const HOST = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::\d{1,5})?$/
const LOCAL = /^(?:localhost|127\.0\.0\.1):\d{1,5}$/
/** A foreign origin. If the Worker ever answered with CORS, this would show it. */
const PROBE_ORIGIN = 'https://cross-origin-probe.example'

/** Paths that must never return data to council-a (ISO-01 and ISO-04 style). */
export function isolationProbes(snapshotId) {
  const snap = snapshotId ?? '2026-01-05-r1'
  return [
    '/data/council-b/index.json',
    `/data/council-b/${snap}/overview.json`,
    '/data/COUNCIL-B/index.json',
    '/data/..%2fcouncil-b%2findex.json',
    `/data/${snap}%2f..%2f..%2fcouncil-b%2findex.json`,
    '/data/%5c..%5ccouncil-b%5cindex.json',
    '/data/index.json%00',
    `/data/${snap}/..%2Foperations.json`,
    '/council-b/index.json',
    '/snapshots/council-a/index.json',
  ]
}

/** Replaces every given secret value in a text with [redacted]. */
export function makeRedactor(values) {
  const secrets = values.filter((v) => typeof v === 'string' && v.length > 0).sort((a, b) => b.length - a.length)
  return (text) => {
    let out = String(text)
    for (const secret of secrets) out = out.split(secret).join('[redacted]')
    return out
  }
}

/** Reads and checks the inputs. Throws an Error whose message holds no value. */
export function readInputs(env) {
  const host = env.STAGING_HOST
  if (typeof host !== 'string' || host === '') throw new Error('STAGING_HOST is not set')
  if (/replace[-_]?me|[<>]/i.test(host)) throw new Error('STAGING_HOST is still a placeholder')
  if (!HOST.test(host)) throw new Error('STAGING_HOST must be a host name only, with no scheme and no path')
  const allowHttp = env.SMOKE_ALLOW_HTTP_LOCALHOST === '1' && LOCAL.test(host)
  const tokens = {}
  for (const council of ['A', 'B']) {
    const id = env[`CF_ACCESS_CLIENT_ID_${council}`]
    const secret = env[`CF_ACCESS_CLIENT_SECRET_${council}`]
    if (!id) throw new Error(`CF_ACCESS_CLIENT_ID_${council} is not set`)
    if (!secret) throw new Error(`CF_ACCESS_CLIENT_SECRET_${council} is not set`)
    tokens[council] = { id, secret }
  }
  if (tokens.A.id === tokens.B.id) throw new Error('the two service tokens must be different tokens')
  return { baseUrl: `${allowHttp ? 'http' : 'https'}://${host}`, tokens }
}

function serviceHeaders(token) {
  return token ? { 'CF-Access-Client-Id': token.id, 'CF-Access-Client-Secret': token.secret } : {}
}

async function send(fetchImpl, baseUrl, path, { method = 'GET', token, headers = {} } = {}) {
  const response = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers: { Origin: PROBE_ORIGIN, ...serviceHeaders(token), ...headers },
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: method === 'POST' ? '' : undefined,
  })
  const body = method === 'HEAD' ? '' : await response.text()
  return { status: response.status, headers: response.headers, body }
}

function corsHeaders(headers) {
  return [...headers.keys()].filter((name) => name.toLowerCase().startsWith('access-control-'))
}

/** ISO-05: the security headers that the Worker puts on every answer. */
export function headerProblems(headers) {
  const problems = []
  const cache = (headers.get('cache-control') ?? '').toLowerCase()
  if (!cache.includes('private') || !cache.includes('no-store')) problems.push('Cache-Control not private, no-store')
  const csp = headers.get('content-security-policy') ?? ''
  if (!csp.includes("default-src 'none'") || !csp.includes("frame-ancestors 'none'")) problems.push('CSP missing or weak')
  if ((headers.get('x-frame-options') ?? '').toUpperCase() !== 'DENY') problems.push('X-Frame-Options not DENY')
  if ((headers.get('x-content-type-options') ?? '').toLowerCase() !== 'nosniff') problems.push('X-Content-Type-Options not nosniff')
  const cors = corsHeaders(headers)
  if (cors.length) problems.push(`CORS header ${cors.join(', ')}`)
  return problems
}

/** True when the edge refused a request with no valid credential. */
function edgeRefused(res) {
  if (res.status === 401 || res.status === 403) return true
  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get('location') ?? ''
    return /\.cloudflareaccess\.com\//i.test(location) || location.includes('/cdn-cgi/access/')
  }
  return false
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * Runs every check. Returns `[{ id, name, pass, detail }]`. `detail` holds
 * statuses and header names only, never a body or a credential.
 */
export async function runSmoke({ baseUrl, tokens, fetchImpl = fetch }) {
  const results = []
  const record = (id, name, pass, detail) => results.push({ id, name, pass, detail })
  const attempt = async (id, name, fn) => {
    try {
      await fn()
    } catch (error) {
      record(id, name, false, `request failed (${error?.name ?? 'error'})`)
    }
  }
  const A = tokens.A
  const B = tokens.B
  let snapshotId = null
  let indexA = null
  let notFoundA = null

  await attempt('EDGE-01', 'No credential: app shell refused at the edge', async () => {
    const res = await send(fetchImpl, baseUrl, '/')
    record('EDGE-01', 'No credential: app shell refused at the edge', edgeRefused(res), `status ${res.status}`)
  })
  await attempt('EDGE-02', 'No credential: data refused at the edge', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json')
    record('EDGE-02', 'No credential: data refused at the edge', edgeRefused(res), `status ${res.status}`)
  })
  await attempt('EDGE-03', 'Wrong service token: refused', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json', { token: { id: 'smoke-not-a-token.access', secret: 'smoke-not-a-secret' } })
    record('EDGE-03', 'Wrong service token: refused', res.status < 200 || res.status >= 300, `status ${res.status}`)
  })

  await attempt('A-01', 'council-a reads its index', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json', { token: A })
    indexA = res
    const json = parseJson(res.body)
    snapshotId = typeof json?.snapshots?.[0]?.snapshot_id === 'string' ? json.snapshots[0].snapshot_id : null
    const ok = res.status === 200 && json?.council_id === 'council-a' && snapshotId !== null
    record('A-01', 'council-a reads its index', ok, `status ${res.status}${ok ? '' : json ? ', council or snapshot list wrong' : ', not JSON'}`)
  })
  await attempt('A-02', 'council-a reads its manifest (synthetic)', async () => {
    if (!snapshotId) return record('A-02', 'council-a reads its manifest (synthetic)', false, 'no snapshot id from A-01')
    const res = await send(fetchImpl, baseUrl, `/data/${snapshotId}/manifest.json`, { token: A })
    const json = parseJson(res.body)
    const ok = res.status === 200 && json?.synthetic === true && json?.council?.id === 'council-a'
    record('A-02', 'council-a reads its manifest (synthetic)', ok, `status ${res.status}`)
  })
  await attempt('A-03', 'Officer token: operations.json is 404', async () => {
    const snap = snapshotId ?? '2026-01-05-r1'
    const res = await send(fetchImpl, baseUrl, `/data/${snap}/operations.json`, { token: A })
    notFoundA = res
    record('A-03', 'Officer token: operations.json is 404', res.status === 404, `status ${res.status}`)
  })
  await attempt('ISO-02', 'Other council named in query and header: ignored', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json?council=council-b&council_id=council-b', {
      token: A,
      headers: { 'X-Council-Id': 'council-b', Cookie: 'council=council-b' },
    })
    const json = parseJson(res.body)
    record('ISO-02', 'Other council named in query and header: ignored', res.status === 200 && json?.council_id === 'council-a', `status ${res.status}`)
  })

  let n = 0
  for (const path of isolationProbes(snapshotId)) {
    n += 1
    const id = `ISO-01.${String(n).padStart(2, '0')}`
    const name = `Probe ${path}`
    await attempt(id, name, async () => {
      const res = await send(fetchImpl, baseUrl, path, { token: A })
      const refused = res.status === 400 || res.status === 403 || res.status === 404
      const leak = /council-b|"council_id"/.test(res.body)
      record(id, name, refused && !leak, `status ${res.status}${leak ? ', body holds council data' : ''}`)
    })
  }

  await attempt('B-01', 'council-b index: not council-a data', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json', { token: B })
    const json = parseJson(res.body)
    const ok = (res.status === 404 || (res.status === 200 && json?.council_id === 'council-b')) && !res.body.includes('council-a')
    record('B-01', 'council-b index: not council-a data', ok, `status ${res.status}`)
  })
  await attempt('B-02', "council-b asks for council-a's snapshot: 404", async () => {
    const snap = snapshotId ?? '2026-01-05-r1'
    const res = await send(fetchImpl, baseUrl, `/data/${snap}/manifest.json`, { token: B })
    record('B-02', "council-b asks for council-a's snapshot: 404", res.status === 404 && !res.body.includes('council-a'), `status ${res.status}`)
  })

  for (const [id, label, res] of [
    ['ISO-05.1', 'Security headers on a data answer', indexA],
    ['ISO-05.2', 'Security headers on a 404 answer', notFoundA],
  ]) {
    if (!res) {
      record(id, label, false, 'no answer to check')
      continue
    }
    const problems = headerProblems(res.headers)
    record(id, label, problems.length === 0, problems.length ? problems.join('; ') : 'all present, no CORS')
  }
  await attempt('ISO-05.3', 'Security headers on the app shell', async () => {
    const res = await send(fetchImpl, baseUrl, '/', { token: A })
    const problems = headerProblems(res.headers)
    if (res.status !== 200) problems.unshift(`status ${res.status}`)
    record('ISO-05.3', 'Security headers on the app shell', problems.length === 0, problems.length ? problems.join('; ') : 'status 200, all present')
  })

  await attempt('ISO-03', 'POST /upload (flag off): 405, Allow GET, HEAD', async () => {
    const res = await send(fetchImpl, baseUrl, '/upload', { method: 'POST', token: A, headers: { 'Content-Type': 'text/csv' } })
    const allow = (res.headers.get('allow') ?? '').replace(/\s+/g, '').toUpperCase()
    record('ISO-03', 'POST /upload (flag off): 405, Allow GET, HEAD', res.status === 405 && allow === 'GET,HEAD', `status ${res.status}, Allow ${allow || 'none'}`)
  })
  await attempt('ISO-06', 'OPTIONS preflight: 405, no CORS', async () => {
    const res = await send(fetchImpl, baseUrl, '/data/index.json', {
      method: 'OPTIONS',
      token: A,
      headers: { 'Access-Control-Request-Method': 'GET' },
    })
    const cors = corsHeaders(res.headers)
    record('ISO-06', 'OPTIONS preflight: 405, no CORS', res.status === 405 && cors.length === 0, `status ${res.status}${cors.length ? `, CORS ${cors.join(', ')}` : ''}`)
  })
  return results
}

/** The PASS/FAIL table as text. */
export function formatTable(results) {
  const rows = results.map((r) => `| ${r.id} | ${r.name} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.detail} |`)
  const failed = results.filter((r) => !r.pass).length
  return ['| ID | Check | Result | Detail |', '|---|---|---|---|', ...rows, '', `${results.length - failed} PASS, ${failed} FAIL`].join('\n')
}

export async function main(env = process.env, out = console.log, err = console.error) {
  const redact = makeRedactor([env.CF_ACCESS_CLIENT_ID_A, env.CF_ACCESS_CLIENT_SECRET_A, env.CF_ACCESS_CLIENT_ID_B, env.CF_ACCESS_CLIENT_SECRET_B])
  let inputs
  try {
    inputs = readInputs(env)
  } catch (error) {
    err(redact(`Smoke test not run: ${error.message}.`))
    return 2
  }
  out(redact(`Smoke test of ${inputs.baseUrl} (${new Date().toISOString()})`))
  const results = await runSmoke(inputs)
  out(redact(formatTable(results)))
  return results.every((r) => r.pass) ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main()
}
